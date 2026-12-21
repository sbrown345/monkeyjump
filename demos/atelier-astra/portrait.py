from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFont

folder = Path("out/astra")
board = Image.new("RGB", (1392, 1060), "#080d17")
draw = ImageDraw.Draw(board)
fonts = Path("/System/Library/Fonts/Supplemental")


def label(x, y, title, size, color, face="Arial Bold"):
    draw.text((x, y), title, fill=color, font=ImageFont.truetype(str(fonts / (face + ".ttf")), size))


label(46, 33, "ATELIER ASTRA     /     CHARACTER STUDY", 21, "#ffc671")
label(46, 76, "The Explorer", 55, "#fff6df", "Georgia")
label(675, 88, "Blender Cycles    /    256 × 256 source renders", 27, "#c0d0df", "Arial")
for row, title in enumerate(("Low", "Three-quarter", "Overhead")):
    y = 173 + row * 290
    draw.rounded_rectangle((35, y, 1357, y + 272), 24, fill="#131c2a")
    label(55, y + 101, title, 25, "#fff6df")
    label(55, y + 141, ("9°", "39°", "72°")[row], 23, "#ffc671")
    for col, pose in enumerate((0, 29, 10, 19)):
        with np.load(folder / f"hero{pose + 32 * row}.npz") as data:
            c = data["beauty"]
        alpha = c[:, :, 3:]
        x = c[:, :, :3] / np.maximum(0.05, alpha)
        x = np.clip((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0, 1) ** 0.48
        pixel = x * alpha * 255 + (1 - alpha) * [19, 28, 42]
        board.paste(Image.fromarray(np.clip(pixel, 0, 255).astype(np.uint8)), (243 + col * 277, y + 9))
board.save("out/visuals/atelier-astra/astra-explorer-cycles.png")
