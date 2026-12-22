"""Chooses which faces the watch needs and how fine each one's picture is, from everywhere the camera can stand.

python3 demos/tilewind-3d/art/faces.py          writes out/tilewind-3d/faces.json
"""
import json
import math

import plan as T


def cross(a, b):
    return (a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0])


def nearest(face, places):
    """The least distance from which the face shows its front."""
    o, u, v = face["o"], face["u"], face["v"]
    n = cross(u, [-c for c in v])
    size = math.sqrt(sum(c * c for c in n))
    lu, lv = sum(c * c for c in u), sum(c * c for c in v)
    best = math.inf
    for p in places:
        d = [a - b for a, b in zip(p, o)]
        front = sum(a * b for a, b in zip(d, n)) / size
        if front < 0.05 and not (face["both"] and abs(front) > 0.05):
            continue
        s = min(max(sum(a * b for a, b in zip(d, u)) / lu, 0), 1)
        t = min(max(sum(a * b for a, b in zip(d, v)) / lv, 0), 1)
        best = min(best, math.dist(p, [o[k] + u[k] * s + v[k] * t for k in range(3)]))
    return best


def main():
    places = T.standing()
    jobs, things = [], []
    for t in T.things():
        faces = []
        for f in t.faces:
            near = nearest(f, places)
            if near > 24:
                continue
            fine = min(max(T.FINE / max(near, 1.5), T.COARSEST), T.FINEST)
            wide, tall = math.dist(f["u"], (0, 0, 0)), math.dist(f["v"], (0, 0, 0))
            columns = f["columns"] if near < 9 else 1
            cell = max(round(wide * fine / columns), 8)
            high = max(round(tall * fine), 8)
            columns, cell = (columns, cell) if cell <= 96 else (math.ceil(wide * fine / 96), 0)
            cell = cell or round(wide * fine / columns)
            high = min(high, 180)
            faces.append(dict(name=f["name"], columns=columns, cell=cell, high=high, o=f["o"], u=f["u"], v=f["v"], both=f["both"]))
            jobs.append(dict(name=f["name"], o=f["o"], u=f["u"], v=f["v"], parts=f["parts"], reach=f["reach"], size=(columns * cell, high)))
        if faces:
            things.append(dict(name=t.name, x=t.x, y=t.y, faces=faces))
    for s in T.sprites():
        x, y, scale = s["at"][0]
        w, h = s["wide"] * scale, s["tall"] * scale
        jobs.append(dict(name=f"sprite-{s['name']}", o=(x - w / 2, y, h), u=(w, 0, 0), v=(0, 0, -h), parts=s["parts"], reach=(w, w), near=(x, y), size=(round(s["wide"] * s["px"]), round(s["tall"] * s["px"]))))
    size = round(2 * T.FLOOR * T.FLOOR_FINE)
    jobs.append(dict(name="floor", o=(-T.FLOOR, T.FLOOR, 0), u=(2 * T.FLOOR, 0, 0), v=(0, -2 * T.FLOOR, 0), parts=["ground"], reach=(0.8, 1), size=(size, size), super=2))
    T.OUT.mkdir(parents=True, exist_ok=True)
    (T.OUT / "faces.json").write_text(json.dumps(jobs))
    (T.OUT / "things.json").write_text(json.dumps(things))
    area = sum(j["size"][0] * j["size"][1] for j in jobs if j["name"] != "floor" and not j["name"].startswith("sprite"))
    cells = sum(f["columns"] for t in things for f in t["faces"])
    print(len(things), "things,", len(jobs), "pictures,", cells, "cells,", area, "wall pixels, floor", size)


main()
