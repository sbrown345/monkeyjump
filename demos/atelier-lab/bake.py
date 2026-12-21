from pathlib import Path

import numpy as np
from PIL import Image
from scipy.ndimage import distance_transform_edt, gaussian_filter

root = Path(__file__).parent
art = root / "resources"
cache = Path("out/astra")
xml = ['<resources>', '  <string id="AppName">Atelier Lab</string>',
       '  <string id="AppNameDebug">Atelier Lab Debug</string>', '  <drawables>']
ids = []


def bitmap(name, image):
    image.save(art / f"{name}.png")
    xml.append(f'    <bitmap id="{name}" filename="{name}.png" automaticPalette="true" dithering="none"/>')


def strips(name, image):
    for start in range(0, 480, 30):
        key = name + str(start)
        tile = image.crop((0, start, 480, start + 30))
        if not tile.getbbox():
            (art / f"{key}.png").unlink(missing_ok=True)
            ids.append("null")
            continue
        bitmap(key, tile)
        ids.append(f"Rez.Drawables.{key}")


def layers():
    source = Image.open(cache / "base144.png")
    bitmap("Preview", source.resize((160, 160), Image.Resampling.LANCZOS))
    rgb = np.array(source.resize((480, 480), Image.Resampling.LANCZOS))
    z = np.load(cache / "view144.npz")["depth"]
    depth = np.array(Image.fromarray(z).resize((480, 480), Image.Resampling.NEAREST))
    band = np.digitize(depth, [8.4, 10.25, 15])
    for k in reversed(range(4)):
        own = band == k
        distance, near = distance_transform_edt(~own, return_indices=True)
        expanded = rgb[tuple(near)].copy()
        soft = gaussian_filter(expanded, (2, 2, 0))
        expanded[distance > 1] = soft[distance > 1]
        visible = own | ((band < k) & (distance <= 22))
        if k == 3:
            visible[:] = True
        image = Image.fromarray(np.dstack((expanded, np.uint8(visible) * 255)))
        strips(f"Plane{k}Row", image)


def brushes():
    alphabet = "ABCDEFGHIJKLMNOP"
    font = ['info face="Bristles" size=6 bold=0 italic=0 charset="" unicode=1 stretchH=100 smooth=0 aa=1 padding=0,0,0,0 spacing=0,0',
            'common lineHeight=6 base=6 scaleW=136 scaleH=8 pages=1 packed=0',
            'page id=0 file="brush.png"', 'chars count=17']
    sheet = np.zeros((8, 136, 4), np.uint8)
    y, x = np.mgrid[:8, :8] - 3.5
    for i, c in enumerate(alphabet + " "):
        a = np.pi * i / 16
        u, v = x * np.cos(a) + y * np.sin(a), y * np.cos(a) - x * np.sin(a)
        ridge = (abs(v + .07 * u**2 + .55) < 1.1 - .075 * abs(u)) & (abs(u) < 3.65)
        if c != " ":
            sheet[:, 8 * i:8 * i + 8][ridge] = 255
        font.append(f"char id={ord(c)} x={i * 8} y=0 width=8 height=8 xoffset=0 yoffset=0 xadvance=6 page=0 chnl=15")
    Image.fromarray(sheet).save(art / "brush.png")
    (art / "brush.fnt").write_text("\n".join(font) + "\n")
    source = Image.open(cache / "base80.png").resize((480, 480), Image.Resampling.LANCZOS)
    rgb = np.array(source).astype(float)
    y, x = np.mgrid[:480, :480]
    gy, gx = np.gradient(gaussian_filter(rgb.mean(2), 2.5))
    flow = .62 * np.sin(x / 39 + y / 42) + .63 * np.sin(y / 21 - x / 53)
    a = np.where(np.hypot(gx, gy) > 2, np.arctan2(gy, gx) + np.pi / 2, flow)
    rng = np.random.default_rng(408)
    d = np.rint((a[3::6, 3::6] + rng.normal(0, .24, (80, 80))) * 16 / np.pi).astype(int) % 16
    strips("Source", source)
    height = np.zeros((480, 480))
    canvas = rgb.copy()
    for row, angles in enumerate(d):
        for col, idx in enumerate(angles):
            x0, y0 = col * 6 + (row % 2) * 3, row * 6
            patch = canvas[y0:y0+8, x0:x0+8]
            h, w = patch.shape[:2]
            angle = np.pi * idx / 16
            dx, dy = x[:h, :w] - 3.5, y[:h, :w] - 3.5
            along = dx * np.cos(angle) + dy * np.sin(angle)
            across = dy * np.cos(angle) - dx * np.sin(angle) + .07 * along**2
            mound = np.maximum(0, 1 - (along / 4.4)**2 - (across / 3.4)**2)
            weight = np.sqrt(mound)[:, :, None] * .64
            colour = rgb[y0+3, min(x0+3, 479)] * rng.uniform(.95, 1.04)
            patch[:] += (colour - patch) * weight
            height[y0:y0+h, x0:x0+w] += mound * (.83 + .17 * np.cos(across * 4))
    slope = np.gradient(height, axis=0) + .5 * np.gradient(height, axis=1)
    canvas *= np.clip(.95 + .28 * slope, .64, 1.16)[:, :, None]
    base = Image.fromarray(np.uint8(np.clip(canvas, 0, 255)))
    strips("Pigment", base)
    bitmap("LauncherIcon", base.crop((140, 77, 340, 277)).resize((65, 65)))
    lines = ['import Toybox.Lang;', 'const STRIPS = [' + ', '.join(ids) + '];',
             '(:extendedCode)', 'function strokes(row as Number) as Array<String> {']
    for j, row in enumerate(d):
        parts = ['"' + ''.join(alphabet[v] if v // 2 == k else ' ' for v in row).rstrip() + '"' for k in range(8)]
        prefix = f'if (row == {j}) ' if j < 79 else ''
        lines.append('    ' + prefix + '{ return [' + ', '.join(parts) + ']; }')
    lines.append('}')
    (root / "source/Study.mc").write_text('\n'.join(lines) + '\n')


layers()
brushes()
xml.extend(['  </drawables>', '  <fonts>', '    <font id="Brush" filename="brush.fnt" antialias="false" filter="ABCDEFGHIJKLMNOP "/>',
            '  </fonts>', '</resources>'])
(art / 'resources.xml').write_text('\n'.join(xml) + '\n')
