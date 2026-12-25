# /// script
# requires-python = ">=3.11"
# dependencies = ["numpy", "scikit-image", "pillow"]
# ///
"""Models the runners, photographs them as each camera sees each lane, and packs the pictures for the watch.

uv run art/bake.py [runners 0,1,...]    writes resources/cast/*, resources/stadium/* and source/Strips.mc
uv run art/bake.py stadium [crowd] [pieces]    only the stadium, or a part of it

Needs Blender on the PATH. Meshes and photographs stay in art/out, and are made again only if this folder's scripts change.
"""
import hashlib
import json
import math
import subprocess
import sys
from pathlib import Path

import numpy as np
from PIL import Image

HERE = Path(__file__).resolve().parent
OUT, CAST = HERE / "out", HERE.parent / "resources" / "cast"
# As in Scene.mc.
FOCAL, EYE, LANE = 850.0, 2.2, 1.22
CHEST = 1.4
# Each camera: degrees from the way the runners go to the way it looks, metres to the player, and pixels the player is
# right of the middle.
START, RACE, AFTER = (118.0, 7.6, -30.0, EYE), (99.0, 7.6, -45.0, EYE), (158.0, 7.6, 0.0, CHEST)
AFTERS = 8
FINER = 2
RUN, DRIVE = [16] + [12] * 7, [16] + [10] * 7
STRIP = 4
TILES, TILE_M, TILE_PX, CHEERS = 12, 32 / 12, (60, 195), 2
BOARD_SCALE = 47
BOX = 330


def camera(lane, view):
    """Where a runner's camera is, from the ground under the runner."""
    turn, away, aside, high = view
    a = math.radians(turn)
    ahead, right = (math.cos(a), math.sin(a)), (math.sin(a), -math.cos(a))
    at = [-away * ahead[i] - aside / FOCAL * away * right[i] for i in (0, 1)]
    return [at[0], at[1] - lane * LANE, high]


def shots(lane):
    race = [(f"run:{i / RUN[lane]:.5f}", RACE) for i in range(RUN[lane])]
    return race + [(f"drive:{i / DRIVE[lane]:.5f}", START) for i in range(DRIVE[lane])] + [("marks", START), ("set", START)]


def afters():
    """The player at the end, glad or worn out."""
    return [(f"{pose}:{i / AFTERS:.5f}", AFTER) for pose in ("cheer", "tired") for i in range(AFTERS)]


def shrunk(photo):
    big = np.asarray(Image.open(photo).convert("RGBA"), np.float32)
    big = np.concatenate([big[..., :3] * big[..., 3:] / 255, big[..., 3:]], 2)
    small = big.reshape(big.shape[0] // FINER, FINER, big.shape[1] // FINER, FINER, 4).mean((1, 3))
    alpha = small[..., 3:]
    colour = np.where(alpha > 0, small[..., :3] / np.maximum(alpha / 255, 1e-3), 0)
    return np.round(np.concatenate([np.clip(colour, 0, 255), np.where(alpha < 20, 0, alpha)], 2)).astype(np.uint8)


def stadium():
    folder, home = OUT / "stadium", HERE.parent / "resources" / "stadium"
    folder.mkdir(parents=True, exist_ok=True)
    home.mkdir(parents=True, exist_ok=True)
    boards = [["FINISH", "finish"]] + [[str(n), f"at{n}"] for n in range(10, 100, 10)]
    at = camera(0, START)
    a = math.radians(START[0])
    away = -at[0] * math.cos(a) - at[1] * math.sin(a)
    right, foot = (-at[0] * math.sin(a) + at[1] * math.cos(a)) / away * FOCAL, (112, 42)
    blocks = dict(camera=at, turn=START[0], focal=FOCAL, wide=128, tall=56, shift=[foot[0] - right, foot[1] - EYE / away * FOCAL])
    (folder / "plan.json").write_text(json.dumps(dict(tiles=TILES, tileM=TILE_M, tilePx=TILE_PX, cheers=CHEERS, boards=boards, boardScale=BOARD_SCALE, blocks=blocks)))
    parts = sys.argv[2:] or ["crowd", "pieces"]
    subprocess.run(["blender", "-b", "--factory-startup", "--python-exit-code", "1", "--python", str(HERE / "stadium.py"), "--", str(folder), *parts], check=True, stdout=subprocess.DEVNULL)
    names = [f"stand{i}" for i in range(CHEERS)] + [name for _, name in boards] + ["cloud0", "cloud1", "blocks"]
    for name in names:
        Image.fromarray(shrunk(folder / f"{name}.png"), "RGBA").save(home / f"{name}.png", optimize=True)
    lines = [f'    <bitmap id="{n}" filename="{n}.png" dithering="none" automaticPalette="false"/>' for n in names]
    (home / "stadium.xml").write_text("<resources>\n<drawables>\n" + "\n".join(lines) + "\n</drawables>\n</resources>\n")


def main():
    lanes = [int(n) for n in sys.argv[1].split(",")] if sys.argv[1:] else list(range(8))
    solid = b"".join((HERE / f).read_bytes() for f in ("body.py", "people.py"))
    shapes = OUT / ("meshes-" + hashlib.sha256(solid).hexdigest()[:10])
    folder = OUT / ("photos-" + hashlib.sha256(solid + (HERE / "photograph.py").read_bytes() + repr((FOCAL, START, RACE, AFTER, FINER)).encode()).hexdigest()[:10])
    shapes.mkdir(parents=True, exist_ok=True)
    folder.mkdir(parents=True, exist_ok=True)
    meshes, photos, wanted = [], [], {}
    for lane in lanes:
        for pose, view in shots(lane) + (afters() if lane == 0 else []):
            mesh = shapes / f"{lane}-{pose.replace(':', '-')}.npz"
            at = camera(lane, view)
            a = math.radians(view[0])
            away = -at[0] * math.cos(a) - at[1] * math.sin(a)
            right = (-at[0] * math.sin(a) + at[1] * math.cos(a)) / away * FOCAL
            down = at[2] / away * FOCAL
            foot = (BOX * 0.55, BOX * 0.86)
            photo = folder / f"{mesh.stem}.png"
            wanted[lane, pose] = (photo, foot)
            if not photo.exists():
                meshes.append(dict(who=lane, pose=pose, cell=0.006))
                photos.append(dict(mesh=str(mesh), out=str(photo), wide=BOX * FINER, tall=BOX * FINER, camera=at, turn=view[0], focal=FOCAL * FINER, shift=[(foot[0] - right) * FINER, (foot[1] - down) * FINER]))
    if meshes:
        (folder / "meshes.json").write_text(json.dumps([m for m in meshes if not (shapes / f"{m['who']}-{m['pose'].replace(':', '-')}.npz").exists()]))
        subprocess.run(["uv", "run", "-q", str(HERE / "body.py"), str(shapes), str(folder / "meshes.json")], check=True, stdout=subprocess.DEVNULL)
        halves = [photos[::2], photos[1::2]]
        running = []
        for i, half in enumerate(halves):
            (folder / f"photos{i}.json").write_text(json.dumps(half))
            running.append(subprocess.Popen(["blender", "-b", "--factory-startup", "--python-exit-code", "1", "--python", str(HERE / "photograph.py"), "--", str(folder / f"photos{i}.json")], stdout=subprocess.DEVNULL))
        if any([p.wait() for p in running]):
            sys.exit("Blender failed")
    pack(lanes, wanted)


def pack(lanes, wanted):
    CAST.mkdir(parents=True, exist_ok=True)
    for old in CAST.glob("*.png"):
        old.unlink()
    lines, table, held = [], [], 0
    for name, lane, poses in [(f"cast_{lane}", lane, shots(lane)) for lane in lanes] + [("after", 0, afters())]:
        boxes, crops = [], []
        for pose, _ in poses:
            photo, foot = wanted[lane, pose]
            picture = shrunk(photo)
            ys, xs = np.nonzero(picture[..., 3])
            x0, x1, y0, y1 = xs.min(), xs.max() + 1, ys.min(), ys.max() + 1
            assert x0 > 0 and y0 > 0 and x1 < BOX and y1 < BOX, (lane, pose, x0, y0, x1, y1)
            crops.append(Image.fromarray(picture[y0:y1, x0:x1], "RGBA"))
            boxes.append([int(x1 - x0), int(y1 - y0), int(round(foot[0] - x0)), int(round(foot[1] - y0))])
            held += (name != "after") * (math.ceil((x1 - x0) * 2 / 64) * 64) * (y1 - y0)
        for n in range(0, len(crops), STRIP):
            part = crops[n : n + STRIP]
            strip = Image.new("RGBA", (sum(c.width for c in part), max(c.height for c in part)))
            x = 0
            for c in part:
                strip.paste(c, (x, 0))
                x += c.width
            file = f"{name}_{n // STRIP}"
            strip.save(CAST / f"{file}.png", optimize=True)
            lines.append(f'    <bitmap id="{file}" filename="{file}.png" dithering="none" automaticPalette="false"/>')
        table.append(dict(boxes=boxes) if name == "after" else dict(run=RUN[lane], drive=DRIVE[lane], boxes=boxes))
    (CAST / "cast.xml").write_text("<resources>\n<drawables>\n" + "\n".join(lines) + '\n</drawables>\n<jsonData id="cast" filename="cast.json"/>\n</resources>\n')
    names = ", ".join(f"Rez.Drawables.cast_{lane}_{n}" for lane in lanes for n in range(math.ceil(len(shots(lane)) / STRIP)))
    ends = ", ".join(f"Rez.Drawables.after_{n}" for n in range(math.ceil(len(afters()) / STRIP)))
    (HERE.parent / "source" / "Strips.mc").write_text(f"import Toybox.Lang;\n\n// Written by art/bake.py.\nfunction strips() as Array<ResourceId> {{\n    return [{names}] as Array<ResourceId>;\n}}\n\nfunction afterStrips() as Array<ResourceId> {{\n    return [{ends}] as Array<ResourceId>;\n}}\n")
    (CAST / "cast.json").write_text(json.dumps(table, separators=(",", ":")))
    print(f"{len(lines)} strips, {held / 1e6:.2f} MB of buffers")


if __name__ == "__main__":
    if sys.argv[1:2] == ["stadium"]:
        stadium()
    else:
        main()
