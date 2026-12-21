from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

cache = Path("out/astra/proof")
proof = Image.new("RGB", (2152, 1544), "#080d17")
draw = ImageDraw.Draw(proof)
fonts = Path("/System/Library/Fonts/Supplemental")


def text(x, y, words, size=24, ink="#d5ddeb", face="Arial", anchor="la"):
    draw.text((x, y), words, fill=ink, font=ImageFont.truetype(str(fonts / (face + ".ttf")), size), anchor=anchor)


def image(name, size):
    return Image.frombytes("RGBA", (size, size), (cache / (name + ".rgba")).read_bytes(), "raw", "BGRA")


amber = "#ffc671"
muted = "#96a9c3"
text(50, 39, "ATELIER ASTRA     /     LIGHT STUDY", 23, amber, "Arial Bold")
text(2102, 39, "FĒNIX 9 PRO     /     MONKEYJUMP RELEASE", 21, muted, "Arial Bold", "ra")
text(50, 91, "The moving shadow of the astrolabe", 51, "#fffbf1", "Georgia")
text(50, 165, "One camera, one panorama. Follow the ring shadow across the stones and the bridge.", 28)
for i, caption in enumerate(("0.1 s", "1.3 s", "2.5 s", "3.7 s")):
    x = 73 + i * 512
    mask = Image.new("L", (466, 466))
    ImageDraw.Draw(mask).ellipse((0, 0, 465, 465), fill=255)
    proof.paste(image(f"light{i}", 466), (x, 229), mask)
    text(x + 233, 710, caption, 25, amber, "Arial Bold", "ma")
draw.line((50, 777, 2102, 777), fill="#2d394e", width=2)
text(50, 808, "The Explorer under the same moving light", 45, "#fffbf1", "Georgia")
text(50, 876, "Each pair shows two headings. The watch relights the same poses as the sun crosses the court.", 26)
for row, caption in enumerate(("Low", "Three-quarter", "Overhead")):
    y = 980 + row * 181
    text(55, y + 55, caption, 25, "#eff4fc", "Arial Bold")
    text(55, y + 92, ("9 degrees", "39 degrees", "72 degrees")[row], 22, muted)
    for col, label in enumerate(("Warm   /   right", "Warm   /   left", "Cool   /   left", "Cool   /   right")):
        x = 284 + col * 458
        if not row:
            text(x + 216, 934, label, 24, amber if col < 2 else "#75d6ef", "Arial Bold", "ma")
        draw.rounded_rectangle((x, y, x + 435, y + 170), 16, fill="#131c2a")
        for yaw in range(2):
            sprite = image(f"hero{row}{yaw}{col}", 128).resize((184, 184), Image.Resampling.LANCZOS)
            proof.paste(sprite, (x + 15 + yaw * 214, y - 6), sprite)
proof.save("out/visuals/atelier-astra/astra-lighting-proof.png")
