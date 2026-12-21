from collections import defaultdict

import numpy as np


class Layers:
    def __init__(self):
        self.triangles = defaultdict(list)
        self.objects = defaultdict(list)

    def add(self, group, a, b, c, material):
        if group == "bridges":
            if max(a[2], b[2], c[2]) <= 0.165:
                group = "ground"
            elif abs(a[0] + b[0] + c[0]) > 12:
                group = "gate"
            else:
                y = (a[1] + b[1] + c[1]) / 3
                group = "near" if y < -6 else "post" if y < 0 else "back"
        self.triangles[group].append((a, b, c, material))

    def build(self, solid, materials):
        for name, triangles in self.triangles.items():
            verts = [v for tri in triangles for v in tri[:3]]
            faces = [(i, i + 1, i + 2) for i in range(0, len(verts), 3)]
            ids = [tri[3] for tri in triangles]
            self.objects[name].append(solid(name, verts, faces, materials, ids))

    def capture(self, camera, look, render, cache):
        cache.mkdir(exist_ok=True)
        look((0, -11.5, 4.1), (0, 0, 4.1))

        def shoot(name, size=768, samples=20, focal=480):
            camera.data.lens = focal * 36 / size
            camera.data.shift_y = -0.375 if name == "wide" else (2.35 - 4.1) * focal / (11.5 * size)
            raw = render(size, samples)
            np.savez(cache / name, rgba=raw["Combined"])

        shoot("center", 466, 24, 410)
        for name in ("far", "lake", "post", "flame"):
            for key, objects in self.objects.items():
                for obj in objects:
                    obj.visible_camera = key == name
            shoot("part-" + name, samples=14)

        for name in ("rose", "front", "rear", "gate", "back", "ground", "lake"):
            for key, objects in self.objects.items():
                for obj in objects:
                    obj.visible_camera = key == name
                    obj.hide_render = key != name and (
                        name not in ("ground", "lake") or (name == "lake" and key == "ground")
                    )
            if name == "ground":
                shoot("wide", 1024)
            else:
                shoot("clean-" + name)
