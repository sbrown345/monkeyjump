import colorsys
import json
import math
import re
import sys
from functools import lru_cache
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parent.parent
FRAMES = ROOT / "out/graphics/frames"
OUT = ROOT / "assets/graphics"
BG, PANEL, TEXT, MUTED = "#0d1524", "#17233a", "#f6ecd9", "#9fb0c9"
GOLD, CYAN, PINK = "#ffc45e", "#62d0ff", "#ff86b5"
SCREEN = 466


@lru_cache(None)
def font(size, bold=False):
    return ImageFont.truetype("/System/Library/Fonts/Avenir Next.ttc", size, index=0 if bold else 5)


@lru_cache(4)
def clip(name):
    info = json.loads((FRAMES / f"{name}.json").read_text())
    raw = np.fromfile(FRAMES / f"{name}.argb", np.uint8)
    return raw.reshape(-1, info["h"], info["w"], 4)[..., [2, 1, 0, 3]], info


def frame(name, i=0):
    return Image.fromarray(clip(name)[0][i])


def card(w, h):
    image = Image.new("RGBA", (w, h))
    draw = ImageDraw.Draw(image)
    draw.rounded_rectangle((0, 0, w - 1, h - 1), 28, fill=BG)
    return image, draw


@lru_cache(None)
def disc(size):
    big = Image.new("L", (size * 4, size * 4))
    ImageDraw.Draw(big).ellipse((4, 4, size * 4 - 5, size * 4 - 5), fill=255)
    return big.resize((size, size), Image.Resampling.LANCZOS)


def watch(image, size):
    image = image.convert("RGB").resize((size, size), Image.Resampling.LANCZOS)
    image.putalpha(disc(size))
    return image


def tile(image, box, w, h, radius=20):
    image = image.convert("RGB").crop(box).resize((w, h), Image.Resampling.LANCZOS)
    mask = Image.new("L", (w * 2, h * 2))
    ImageDraw.Draw(mask).rounded_rectangle((0, 0, w * 2 - 1, h * 2 - 1), radius * 2, fill=255)
    image.putalpha(mask.resize((w, h), Image.Resampling.LANCZOS))
    return image


def put(base, image, x, y):
    base.alpha_composite(image, (round(x), round(y)))


def words(draw, x, y, text, size=30, fill=TEXT, bold=False, anchor="ma"):
    draw.multiline_text((x, y), text, font=font(size, bold), fill=fill, anchor=anchor, align="center" if anchor[0] == "m" else "left", spacing=4)


def ring(draw, x, y, r, colour, width=5):
    draw.ellipse((x - r - 2, y - r - 2, x + r + 2, y + r + 2), outline="#0d1524", width=width + 4)
    draw.ellipse((x - r, y - r, x + r, y + r), outline=colour, width=width)


def save(name, frames, ms, quality=66):
    if frames[0].width > 1000:
        frames = [f.resize((1000, round(f.height / 1.2)), Image.Resampling.LANCZOS) for f in frames]
    path = OUT / f"{name}.webp"
    frames[0].save(path, save_all=True, append_images=frames[1:], duration=ms, loop=0, quality=quality, method=4)
    print(f"{path.relative_to(ROOT)} {frames[0].size} {len(frames)} frames {path.stat().st_size // 1024} KB")


def thumbnails():
    lab = clip("lab-sway")[1]["times"]
    for name, source, picks, ms in [
        ("thumb-light", "sunflower-raised", range(0, 48, 2), 150),
        ("thumb-camera", "camera-orbit", range(0, 48, 2), 150),
        ("thumb-walk", "astra-orbit", range(0, 90, 3), 105),
        ("thumb-layers", "lab-sway", range(0, len(lab), 2), 150),
    ]:
        save(name, [watch(frame(source, i), 280) for i in picks], ms, 62)


def light_compare():
    frames = []
    for i in range(0, 48):
        image, draw = card(1200, 680)
        for x, source, title in [(45, "sunflower-torch", "Flat print, same lamp"), (615, "sunflower-raised", "Raised paint")]:
            put(image, watch(frame(source, i), 540), x, 28)
            words(draw, x + 270, 592, title, 38, bold=True)
        frames.append(image)
    save("light-compare", frames, 85)


def light_ridges():
    xs = np.linspace(40, 660, 621)
    bumps = sum(np.exp(-(((xs - c) / 34) ** 2)) * 74 for c in (110, 230, 350, 470, 590))
    ys = 430 - bumps
    slope = np.gradient(ys, xs)
    nx, ny = slope / np.hypot(1, slope), -1 / np.hypot(1, slope)
    frames = []
    for i in range(48):
        angle = i / 48 * 2 * math.pi - 2.4
        lx, ly = math.cos(angle), -0.12
        length = math.hypot(lx, ly)
        image, draw = card(1200, 600)
        lamp = (350 + 290 * math.cos(angle), 105)
        for c in (110, 230, 350, 470, 590):
            draw.line((*lamp, c, 368), fill="#4b4636", width=3)
        lit = np.clip((nx * lx + ny * ly) / length, 0, 1)
        body = Image.new("RGBA", (1400, 620))
        pen = ImageDraw.Draw(body)
        pen.polygon([(80, 520), *((2 * x, 2 * y - 420) for x, y in zip(xs, ys)), (1320, 520)], fill="#5b3414")
        for x, y, glow in zip(xs, ys, lit):
            colour = tuple(int(a + (b - a) * min(1, glow * 1.5)) for a, b in zip((74, 41, 20), (255, 214, 104)))
            pen.ellipse((2 * x - 15, 2 * y - 435, 2 * x + 15, 2 * y - 405), fill=colour)
        put(image, body.resize((700, 310), Image.Resampling.LANCZOS), 0, 210)
        draw.ellipse((lamp[0] - 24, lamp[1] - 24, lamp[0] + 24, lamp[1] + 24), fill="#fff7cb", outline=GOLD, width=7)
        words(draw, 350, 26, "Lamp", 28, MUTED)
        words(draw, 350, 494, "Thick paint, cut through the side", 32, bold=True)
        words(draw, 350, 540, "Slopes that face the lamp turn bright", 27, MUTED)
        put(image, tile(frame("sunflower-raised", i), (150, 30, 280, 160), 440, 440), 715, 40)
        words(draw, 935, 494, "The same petals on the watch", 32, bold=True)
        words(draw, 935, 540, "Bright edges swap sides", 27, MUTED)
        frames.append(image)
    save("light-ridges", frames, 85)


def relief_codes():
    rows = [np.asarray(Image.open(ROOT / f"demos/sunflower/resources/Relief{y}.png").convert("RGB")).astype(float) for y in range(0, 466, 39)]
    rgb = np.concatenate(rows)[:SCREEN]
    return (np.rint(rgb[..., 0] * 7 / 255) * 32 + np.rint(rgb[..., 1] * 7 / 255) * 4 + np.rint(rgb[..., 2] / 85)).astype(int)


def direction_map():
    table = [colorsys.hsv_to_rgb((v % 16) / 16, min(1, v // 16 / 6), 0.96) for v in range(256)]
    return Image.fromarray((np.array(table)[relief_codes()] * 255).astype(np.uint8))


def light_recipe():
    directions = direction_map()
    frames = []
    for i in range(48):
        image, draw = card(1200, 470)
        parts = [
            (frame("sunflower-flat"), "Colour", "saved once"),
            (directions, "Which way\neach dab faces", "saved once"),
            (frame("sunflower-shade", i), "Darken slopes\nfacing away", "every frame"),
            (frame("sunflower-raised", i), "Add glints and\na pool of light", "every frame"),
        ]
        for k, (picture, title, when) in enumerate(parts):
            x = 28 + k * 292
            put(image, watch(picture, 268), x, 28)
            words(draw, x + 134, 312, title, 29, bold=True)
            words(draw, x + 134, 408, when, 26, CYAN if when == "saved once" else GOLD)
        frames.append(image)
    save("light-recipe", frames, 85)


def camera_parallax():
    notes = clip("camera-slide")[1]["notes"]
    frames = []
    size, left, top = 560, 28, 28
    scale = size / SCREEN
    focal, distance = 410, 11.5
    things = [("Moon", 13.4, 343, 70, PINK), ("Window", 0, 233, 174, CYAN), ("Lamp", -5.1, 311, 392, GOLD)]
    for i, (eye,) in enumerate(notes):
        image, draw = card(1200, 680)
        put(image, watch(frame("camera-slide", i), size), left, top)
        plan = lambda x, y: (880 + x * 37, 340 - y * 17)
        draw.rounded_rectangle((620, 28, 1172, 588), 24, fill=PANEL)
        ex, ey = plan(eye, -distance)
        for name, depth, neutral, height, colour in things:
            u = neutral + eye * (focal / distance - focal / (distance + depth))
            x0, x1, y = left + neutral * scale, left + u * scale, top + height * scale
            draw.line((x0, y, x1, y), fill=colour, width=8)
            ring(draw, x1, y, 28, colour)
            world = (neutral - 233) * (distance + depth) / focal
            px, py = plan(world, depth)
            draw.line((ex, ey, px, py), fill=colour, width=4)
            draw.ellipse((px - 15, py - 15, px + 15, py + 15), fill=colour)
            words(draw, px + (28 if name == "Lamp" else -28), py, name, 30, colour, True, "lm" if name == "Lamp" else "rm")
        draw.rounded_rectangle((ex - 26, ey - 17, ex + 26, ey + 17), 8, fill=TEXT)
        draw.polygon([(ex - 10, ey - 17), (ex + 10, ey - 17), (ex + 18, ey - 32), (ex - 18, ey - 32)], fill=TEXT)
        words(draw, left + size / 2, 606, "What you see", 34, bold=True)
        words(draw, 896, 606, "The room from above", 34, bold=True)
        frames.append(image)
    save("camera-parallax", frames, 85)


def matte(layer):
    black, white = (np.asarray(frame(f"camera-layer-{layer}-{s}").convert("RGB")).astype(float) for s in ("black", "white"))
    alpha = np.clip(1 - (white - black).mean(axis=2) / 255, 0, 1)
    rgb = np.where(alpha[..., None] > 0.01, black / np.maximum(alpha[..., None], 0.01), 0)
    return Image.fromarray(np.dstack([np.clip(rgb, 0, 255), alpha * 255]).astype(np.uint8))


def exploded(name, layers, labels, footer):
    mask = np.asarray(disc(SCREEN)).astype(float) / 255
    flat = []
    for layer in layers:
        a = np.asarray(layer.convert("RGBA")).copy()
        a[..., 3] = (a[..., 3] * mask).astype(np.uint8)
        flat.append(Image.fromarray(a))
    plate = Image.new("RGBA", (SCREEN, SCREEN))
    ImageDraw.Draw(plate).ellipse((3, 3, 462, 462), fill=(98, 140, 200, 42), outline=(160, 195, 240, 150), width=4)
    n, frames, times = len(flat), [], []
    steps = [(0, 900)] + [(t / 12, 60) for t in range(1, 12)] + [(1, 3600)] + [(t / 12, 60) for t in range(11, 0, -1)]
    for t, ms in steps:
        ease = t * t * (3 - 2 * t)
        image, draw = card(1200, 640)
        spread = 1080 / n
        for k, layer in enumerate(flat):
            sx = 1.1 + (min(0.62, spread / 330) - 1.1) * ease
            sy = 1.1 + (0.86 - 1.1) * ease
            shear = -0.24 * ease
            cx = 600 + ((k + 0.5) * spread + 60 - 600) * ease
            cy = 284 - 26 * ease
            inverse = (1 / sx, 0, 233 - cx / sx, -shear / (sx * sy), 1 / sy, 233 - cy / sy + shear * cx / (sx * sy))
            for part, strength in ((plate, ease), (layer, 1)):
                if strength == 0:
                    continue
                moved = part.transform(image.size, Image.Transform.AFFINE, inverse, Image.Resampling.BICUBIC)
                if strength < 1:
                    moved.putalpha(moved.getchannel("A").point(lambda v: int(v * strength)))
                image.alpha_composite(moved)
            if t == 1:
                words(draw, cx, 492, str(k + 1), 30, GOLD, True)
                words(draw, cx, 530, labels[k], 27)
        if t < 1:
            words(draw, 600, 566, footer, 34, bold=True)
        frames.append(image)
        times.append(ms)
    save(name, frames, times)


def camera_layers():
    layers = [frame("camera-layer-back")] + [matte(k) for k in ("floor", "far", "gates", "middle", "hero", "near")]
    exploded("camera-layers", layers, ["Sky and\nwater", "Floor", "Far\npillars", "Gates", "Window", "Explorer", "Near\nlamps"], "One room, seven groups of pictures")


def lab_layers():
    layers = [frame(f"lab-plane{k}").crop((7, 7, 473, 473)) for k in range(4)]
    exploded("lab-layers", layers, ["Lake and sky\nslide backwards", "Court\nstays still", "Pagoda\nslides forwards", "Branches slide\ntwice as far"], "One picture, cut into four")


def camera_floor():
    frames = []
    for i in range(48):
        image, draw = card(1200, 680)
        for x, source, title in [(45, "camera-strips", "The floor is 26 flat strips"), (615, "camera-orbit", "What you see")]:
            put(image, watch(frame(source, i), 540), x, 28)
            words(draw, x + 270, 592, title, 38, bold=True)
        frames.append(image)
    save("camera-floor", frames, 85)


def pair(name, titles, sides, box, ms):
    x0, y0, x1, y1 = box
    w, h = 388, round(388 * (y1 - y0) / (x1 - x0))
    frames = []
    for left, right in sides:
        image, draw = card(820, h + 84)
        for k, picture in enumerate((left, right)):
            put(image, tile(picture, box, w, h), 14 + k * 404, 14)
            words(draw, 14 + k * 404 + w / 2, h + 26, titles[k], 32, MUTED if k == 0 else GOLD, True)
        frames.append(image)
    save(name, frames, ms, 70)


def walk_effects():
    sprites, info = clip("astra-mask-sprite")[0], clip("astra-mask-on")[1]
    sides = []
    for i in range(14, 74, 2):
        real = frame("astra-mask-on", i)
        x, y, size, _ = info["notes"][i]
        naive = real.copy()
        naive.alpha_composite(Image.fromarray(sprites[i]).resize((size, size), Image.Resampling.BILINEAR), (x, y))
        sides.append((naive, real))
    pair("walk-depth", ("Without a depth mask", "With"), sides, (90, 150, 330, 330), 80)
    pair("walk-shadow", ("No shadow", "Shadow"), [(frame("astra-shadow-off", i), frame("astra-shadow-on", i)) for i in range(0, 48, 2)], (120, 250, 300, 385), 90)
    pair("walk-sun", ("Shadows off", "Shadows move"), [(frame("astra-sun-off", i), frame("astra-sun-on", i)) for i in range(0, 220, 6)], (45, 75, 421, 357), 200)
    pair("walk-water", ("One frame", "Live"), [(frame("astra-water", 0), frame("astra-water", i)) for i in range(0, 44, 2)], (24, 130, 164, 235), 75)
    pair("walk-seal", ("Switch off", "Switch on"), [(frame("astra-seal-off", i), frame("astra-seal", i)) for i in range(0, 60, 3)], (45, 75, 421, 357), 105)


def walk_rain():
    info = clip("astra-rain")[1]
    frames = []
    for i in range(0, 90, 2):
        (now,) = info["notes"][i]
        t = now // 10
        y = t % SCREEN
        x = 115 + math.trunc(math.trunc(math.sin((t // 2 & 255) / 128 * math.pi) * 256) / 24) + (t // SCREEN * 37) % 65
        if not 50 < y < 416:
            continue
        real = frame("astra-rain", i)
        image, draw = card(820, 472)
        put(image, watch(real, 388), 14, 14)
        s = 388 / SCREEN
        draw.rectangle((14 + (x - 20) * s, 14 + (y - 20) * s, 14 + (x + 20) * s, 14 + (y + 20) * s), outline=GOLD, width=4)
        put(image, tile(real, (x - 20, y - 20, x + 20, y + 20), 388, 388), 418, 14)
        words(draw, 208, 414, "Drops on the glass", 32, MUTED, True)
        words(draw, 612, 414, "Up close, the view shifts", 32, GOLD, True)
        frames.append(image)
    save("walk-rain", frames, 90, 70)


def walk_loading():
    notes = clip("astra-orbit")[1]["notes"]
    frames = []
    for i in range(0, 78):
        angle, target, row, rays = notes[i]
        image, draw = card(1200, 620)
        put(image, watch(frame("astra-orbit", i), 564), 28, 28)
        if 0 < row < 12:
            y = 28 + row * 39 * 564 / SCREEN
            half = math.sqrt(max(0, 282**2 - (y - 310) ** 2))
            draw.line((310 - half, y, 310 + half, y), fill=GOLD, width=5)
        stages = [("Turn with previews", angle / target, "16 small views"), ("Paint the sharp picture", min(row, 12) / 12, "12 strips"), ("Add moving sunlight", max(0, row - 12) / 12, "12 strips"), ("Add coloured beams", rays / 6, "6 strips")]
        for k, (title, done, detail) in enumerate(stages):
            y = 62 + k * 130
            active = 0 < done < 1
            words(draw, 640, y, title, 36, GOLD if active else TEXT if done == 1 else MUTED, True, "la")
            words(draw, 1160, y + 7, detail, 27, MUTED, anchor="ra")
            draw.rounded_rectangle((640, y + 58, 1160, y + 74), 8, fill=PANEL)
            if done:
                draw.rounded_rectangle((640, y + 58, 640 + max(16, 520 * done), y + 74), 8, fill=GOLD if active else CYAN)
        frames.append(image)
    save("walk-loading", frames, [90] * (len(frames) - 1) + [1200], 70)


def lab_paint():
    times = clip("lab-paint")[1]["times"]
    box = (123, 128, 343, 348)
    frames = []
    for i in range(0, 90, 2):
        if times[i] - times[0] > 2_244_000:
            break
        image, draw = card(1200, 420)
        plain = lambda k: frame(f"lab-plane{k}").crop((229, 221, 385, 377)).resize((468, 468), Image.Resampling.NEAREST)
        parts = [(plain(4), "Original"), (plain(5), "Painted over"), (frame("lab-strokes", i), "Moving highlights"), (frame("lab-paint", i), "Together")]
        for k, (picture, title) in enumerate(parts):
            x = 24 + k * 291
            put(image, tile(picture, box, 279, 279), x, 24)
            words(draw, x + 140, 322, title, 31, GOLD if k == 3 else TEXT, True)
            words(draw, x + 140, 366, ["", "saved once", "every frame", ""][k], 26, MUTED)
        frames.append(image)
    save("lab-paint", frames, 65)


def unpack(colour):
    return colour >> 16 & 255, colour >> 8 & 255, colour & 255


def how_numbers():
    codes = relief_codes()
    left, top, n, cell = 246, 92, 9, 42
    notes = clip("sunflower-palette")[1]["notes"]
    frames = []
    for i in range(48):
        image, draw = card(1200, 560)
        palette = [unpack(c) for c in notes[i]]
        for y in range(n):
            for x in range(n):
                code = codes[top + y, left + x]
                box = (32 + x * cell, 32 + y * cell, 32 + (x + 1) * cell - 2, 32 + (y + 1) * cell - 2)
                draw.rectangle(box, fill=palette[code])
                ink = "#0d1524" if sum(palette[code]) > 330 else TEXT
                draw.text((box[0] + 20, box[1] + 20), str(code), font=font(19, True), fill=ink, anchor="mm")
        for code, colour in enumerate(palette):
            x, y = 456 + code % 16 * 18, 77 + code // 16 * 18
            draw.rectangle((x, y, x + 15, y + 15), fill=colour)
        x0, y0, size = 790, 32, 376
        put(image, watch(frame("sunflower-palette", i), size), x0, y0)
        s = size / SCREEN
        draw.rectangle((x0 + left * s - 5, y0 + top * s - 5, x0 + (left + n) * s + 5, y0 + (top + n) * s + 5), outline=PINK, width=4)
        for x, title, detail, colour in [(221, "Pixels hold numbers", "never change", CYAN), (599, "256 colours", "rewritten every frame", GOLD), (978, "The picture repaints", "in one stamp", TEXT)]:
            words(draw, x, 434, title, 33, bold=True)
            words(draw, x, 484, detail, 28, colour)
        words(draw, 429, 200, "+", 44, MUTED, True)
        words(draw, 767, 200, "=", 44, MUTED, True)
        frames.append(image)
    save("how-numbers", frames, 85)


GROUPS = ["#ff7a7a", "#ffb055", "#ffe267", "#93e87c", "#5fe3d0", "#6db4ff", "#a693ff", "#ff8fd6"]


def brush_rows():
    source = (ROOT / "demos/atelier-lab/source/Study.mc").read_text()
    rows = []
    for body in re.findall(r"return \[(.*?)\];", source):
        groups = [g.ljust(80) for g in re.findall(r'"([^"]*)"', body)]
        rows.append("".join(max(column) for column in zip(*groups)))
    return rows


# The compiled font trims the 8 pixel marks to its 6 pixel cell.
BRUSH_CELL = 6


def brush_mark(letter, size, colour):
    sheet = Image.open(ROOT / "demos/atelier-lab/resources/brush.png").convert("RGBA").getchannel("A")
    k = ord(letter) - 65
    mask = sheet.crop((k * 8, 0, k * 8 + BRUSH_CELL, BRUSH_CELL)).resize((size, size), Image.Resampling.NEAREST)
    mark = Image.new("RGBA", (size, size), colour)
    mark.putalpha(mask)
    return mark


def how_font():
    text = brush_rows()
    alpha = clip("lab-relief")[0][0][..., 3] > 0
    row0, col0, rows, cols, step = 44, 40, 11, 20, 26
    typed = np.zeros((SCREEN, SCREEN), bool)
    sheet = np.asarray(Image.open(ROOT / "demos/atelier-lab/resources/brush.png").convert("RGBA"))[..., 3] > 0
    for r in range(1, 76):
        for c in range(1, 76):
            k = ord(text[r][c]) - 65
            x, y = c * 6 + r % 2 * 3, r * 6
            typed[y:y + 6, x:x + 6] = sheet[:BRUSH_CELL, k * 8:k * 8 + BRUSH_CELL]
    if not (typed[12:440, 12:440] == alpha[12:440, 12:440]).all():
        raise SystemExit("The drawn brush text doesn't match the app's")
    frames, times = [], []
    for done in [0, *range(4, rows * cols, 7), rows * cols]:
        image, draw = card(1200, 730)
        words(draw, 600, 24, "In this font, every letter is a brush mark", 36, bold=True)
        for k in range(16):
            x = 42 + k * 70
            draw.rounded_rectangle((x, 84, x + 62, 194), 10, fill=PANEL)
            words(draw, x + 31, 90, chr(65 + k), 32, GROUPS[k // 2], True)
            put(image, brush_mark(chr(65 + k), 42, GROUPS[k // 2]), x + 10, 140)
        for x in (42, 614):
            draw.rounded_rectangle((x, 222, x + 544, 222 + 338), 16, fill=PANEL)
        for i in range(done):
            r, c = divmod(i, cols)
            letter = text[row0 + r][col0 + c]
            colour = GROUPS[(ord(letter) - 65) // 2]
            x, y = c * step + r % 2 * step / 2, 246 + r * (step + 1)
            words(draw, 60 + x, y + 12, letter, 25, colour, True, "mm")
            put(image, brush_mark(letter, 24, colour), 620 + x, y)
        words(draw, 314, 578, "What the app types", 34, bold=True)
        words(draw, 886, 578, "What appears", 34, GOLD, True)
        words(draw, 600, 650, "80 lines of 80 letters cover the screen: 6,400 marks, typed once", 29, MUTED)
        frames.append(image)
        times.append(110)
    times[0], times[-1] = 700, 3200
    save("how-font", frames, times)


def how_font_light():
    relief = clip("lab-relief")[0][0].astype(int)
    group = (relief[..., 2] & 7) | (relief[..., 1] & 1) << 3
    table = np.array([(23, 35, 58), *(unpack(int(c[1:], 16)) for c in GROUPS)], np.uint8)
    coloured = Image.fromarray(table[np.where(relief[..., 3] > 0, group, 0)]).crop((7, 7, 473, 473))
    info = clip("lab-whole")[1]
    frames = []
    for i in range(0, 90, 2):
        if info["times"][i] - info["times"][0] > 2_244_000:
            break
        image, draw = card(1200, 560)
        put(image, tile(coloured, (163, 163, 303, 303), 376, 376), 32, 32)
        for k in range(8):
            y = 40 + k * 46
            put(image, brush_mark(chr(65 + 2 * k), 30, GROUPS[k]), 462, y)
            put(image, brush_mark(chr(66 + 2 * k), 30, GROUPS[k]), 502, y)
            draw.rounded_rectangle((548, y + 5, 736, y + 27), 11, fill=PANEL)
            glow = (info["notes"][i][k + 1] >> 16 & 248) / 80
            if glow > 0.12:
                draw.rounded_rectangle((548, y + 5, 548 + 188 * min(1, glow), y + 27), 11, fill="#fff0c4")
        put(image, tile(frame("lab-whole", i), (163, 163, 303, 303), 376, 376), 792, 32)
        for x, title, detail, colour in [(220, "The typed marks", "never change", CYAN), (599, "8 brightnesses", "rewritten every frame", GOLD), (980, "On the watch", "light seems to turn", TEXT)]:
            words(draw, x, 434, title, 33, bold=True)
            words(draw, x, 484, detail, 28, colour)
        frames.append(image)
    save("how-font-light", frames, 65)


def how_slices():
    sprites, info = clip("astra-mask-sprite")[0], clip("astra-mask-on")[1]
    frames = []
    for i in range(14, 74, 2):
        px, py, size, mask = info["notes"][i]
        image, draw = card(1200, 560)
        side = 376
        explorer = Image.fromarray(sprites[i]).resize((side, side), Image.Resampling.LANCZOS)
        ghost = explorer.copy()
        ghost.putalpha(ghost.getchannel("A").point(lambda v: v // 6))
        draw.rounded_rectangle((112, 32, 112 + side, 32 + side), 16, fill=PANEL)
        put(image, ghost, 112, 32)
        scene, s = tile(frame("astra-mask-on", i), (px - 20, py - 20, px + size + 20, py + size + 20), side, side), side / (size + 40)
        put(image, scene, 712, 32)
        for band in range(4):
            span = mask >> band * 8 & 255
            lo, hi = (span & 15) / 15, (span >> 4) / 15
            y0, y1 = band / 4, (band + 1) / 4
            if hi <= lo:
                continue
            box = (round(lo * side), round(y0 * side), round(hi * side), round(y1 * side))
            put(image, explorer.crop(box), 112 + box[0], 32 + box[1])
            draw.rectangle((112 + box[0], 32 + box[1], 111 + box[2], 31 + box[3]), outline=GOLD, width=3)
            draw.rectangle((712 + (20 + lo * size) * s, 32 + (20 + y0 * size) * s, 712 + (20 + hi * size) * s, 32 + (20 + y1 * size) * s), outline=GOLD, width=3)
        words(draw, 300, 434, "Up to four slices", 33, bold=True)
        words(draw, 300, 484, "only the parts in gold are drawn", 28, GOLD)
        words(draw, 900, 434, "In the scene", 33, bold=True)
        words(draw, 900, 484, "the pillars seem to be in front", 28, MUTED)
        frames.append(image)
    save("how-slices", frames, 110)


def how_blend():
    box, side = (150, 45, 290, 185), 252
    frames = []
    for i in range(0, 48, 2):
        image, draw = card(1200, 640)
        rows = [
            (36, "\u00d7", ["sunflower-flat", "sunflower-palette", "sunflower-shade"], "Multiply", "White changes nothing.\nGrey makes it darker."),
            (334, "+", ["sunflower-shade", "sunflower-glints", "sunflower-lit"], "Add", "Black changes nothing.\nLight makes it brighter."),
        ]
        for y, sign, sources, title, detail in rows:
            for k, source in enumerate(sources):
                put(image, tile(frame(source, 0 if source == "sunflower-flat" else i), box, side, side), 32 + k * 302, y)
            words(draw, 309, y + side / 2, sign, 46, GOLD, True, "mm")
            words(draw, 611, y + side / 2, "=", 46, GOLD, True, "mm")
            words(draw, 912, y + 66, title, 38, GOLD, True, "la")
            words(draw, 912, y + 124, detail, 24, TEXT, anchor="la")
        frames.append(image)
    save("how-blend", frames, 150)


def how_stretch():
    gates = [("left", -4.78, 0, PINK, (0.69, 1), 28, 316, (0, 184)), ("right", 4.78, 464, CYAN, (0, 0.33), 908, 620, (326, 184))]
    w, h = 264, 396
    zoom = w / 140
    frames = []
    for i, (eye, height, distance) in enumerate(clip("camera-stretch")[1]["notes"]):
        image, draw = card(1200, 540)
        focal = 410 / distance
        ox, oy, scale = 233 + eye * focal, 233 + (2.35 - height) * focal, focal * 11.5 / 480
        scene = frame("camera-stretch", i)
        for side, place, column, colour, (start, stop), stored, live, (cx, cy) in gates:
            gate = frame("camera-gate-" + side)
            u0, v0, u1, v1 = gate.getchannel("A").getbbox()
            u0, u1 = round(u0 + (u1 - u0) * start), round(u0 + (u1 - u0) * stop)
            arch = gate.crop((u0, v0, u1, v1))
            fit = min((w - 40) / arch.width, (h - 40) / arch.height)
            aw, ah = round(arch.width * fit), round(arch.height * fit)
            x, y = stored + (w - aw) // 2, 24 + (h - ah) // 2
            draw.rectangle((x - 5, y - 5, x + aw + 4, y + ah + 4), fill=PANEL, outline=colour, width=5)
            put(image, arch.resize((aw, ah), Image.Resampling.LANCZOS), x, y)
            wide, lean = scale * (1 - 0.76 * eye / place), scale * (height - 4.1) / place
            view = scene.convert("RGB").crop((cx, cy, cx + 140, cy + 210)).resize((w * 2, h * 2), Image.Resampling.LANCZOS)
            corners = []
            for u, v in ((u0, v0), (u1, v0), (u1, v1), (u0, v1)):
                offset = u + column - 384
                corners.append(((ox + offset * wide - 0.24 * eye * focal - cx) * zoom * 2, (oy + offset * lean + (v + 29.04348) * scale - cy) * zoom * 2))
            ImageDraw.Draw(view).line([*corners, *corners[:2]], fill=colour, width=10, joint="curve")
            put(image, tile(view, (0, 0, w * 2, h * 2), w, h), live, 24)
            words(draw, stored + w / 2, 438, "Stored picture", 31, bold=True)
            words(draw, stored + w / 2, 482, "never changes", 27, CYAN)
        words(draw, 600, 438, "On the watch as the camera moves", 31, bold=True)
        words(draw, 600, 482, "stretched and slanted every frame", 27, GOLD)
        frames.append(image)
    save("how-stretch", frames, 85)


FIGURES = [thumbnails, light_compare, light_ridges, light_recipe, camera_parallax, camera_layers, camera_floor, walk_loading, walk_effects, walk_rain, lab_layers, lab_paint, how_numbers, how_font, how_font_light, how_slices, how_blend, how_stretch]
for figure in FIGURES:
    if len(sys.argv) == 1 or figure.__name__ in sys.argv[1:]:
        figure()
