import json
import sys
from pathlib import Path

import numpy as np
from PIL import Image
from scipy.cluster.vq import kmeans2, vq
from scipy.ndimage import gaussian_filter, map_coordinates
from scipy.spatial.distance import cdist

cache = Path("out/astra")
route = json.loads((cache / "route.json").read_text())
art = Path(__file__).parent / "resources/drawables"
rng = np.random.default_rng(422)
cloud = rng.normal(size=(256, 1024))
sky_noise = sum(gaussian_filter(cloud, (s, 3 * s), mode="wrap") * s for s in (1, 3, 9, 23))
stars = gaussian_filter((rng.random((256, 1024)) > 0.9977) * 2.0, 0.56)
indices = np.arange(256)
canonical = np.column_stack(
    [(indices >> 5) * 255 // 7, ((indices >> 2) & 7) * 255 // 7, (indices & 3) * 85, (indices != 0) * 255]
).astype(np.uint8)


def void_and_cluster(n=64, sigma=1.9):
    kernel = np.fft.fft2(np.exp(-np.minimum(np.arange(n), n - np.arange(n)) ** 2 / (2 * sigma**2))[:, None]
                         * np.exp(-np.minimum(np.arange(n), n - np.arange(n)) ** 2 / (2 * sigma**2))[None, :])

    def energy(bits):
        return np.real(np.fft.ifft2(np.fft.fft2(bits) * kernel))

    bits = np.random.default_rng(7).random((n, n)) < 0.1
    while True:
        e = energy(bits)
        tight = np.argmax(np.where(bits, e, -np.inf))
        bits.flat[tight] = False
        e = energy(bits)
        void = np.argmin(np.where(bits, np.inf, e))
        bits.flat[void] = True
        if void == tight:
            break
    rank = np.zeros(n * n, int)
    ones = bits.copy()
    for r in range(ones.sum() - 1, -1, -1):
        e = energy(ones)
        tight = np.argmax(np.where(ones, e, -np.inf))
        ones.flat[tight] = False
        rank[tight] = r
    for r in range(bits.sum(), n * n):
        e = energy(bits)
        void = np.argmin(np.where(bits, np.inf, e))
        bits.flat[void] = True
        rank[void] = r
    return ((rank + 0.5) / (n * n)).reshape(n, n)


def blue_noise(shape, shift=(0, 0)):
    path = cache / "bluenoise.npy"
    if not path.exists():
        np.save(path, void_and_cluster())
    tile = np.roll(np.load(path), shift, (0, 1))
    reps = (-(-shape[0] // len(tile)), -(-shape[1] // len(tile)))
    return np.tile(tile, reps)[: shape[0], : shape[1]]


def dither_classes(points, centers, noise, width):
    points, centers = points.astype(np.float64), centers.astype(np.float64)
    near = np.argsort(cdist(points, centers, "sqeuclidean"), 1)[:, :2]
    a, b = centers[near[:, 0]], centers[near[:, 1]]
    span = b - a
    t = ((points - a) * span).sum(1) / np.maximum((span**2).sum(1), 1e-9)
    return np.where((t - 0.5) / width + 0.5 > noise, near[:, 1], near[:, 0])


def json_out(name, value):
    (cache / name).write_text(json.dumps(value))


def camera_axes(cam):
    forward = np.array([0, 0, cam["aim"]]) - cam["eye"]
    forward /= np.linalg.norm(forward)
    right = np.array([np.cos(cam["yaw"]), np.sin(cam["yaw"]), 0])
    up = np.cross(right, forward)
    return forward, right, up


def sky(cam, n, world):
    y, x = np.mgrid[:n, :n]
    forward, right, up = camera_axes(cam)
    ray = forward * cam["f"] * n / 466 + (x[..., None] - n / 2) * right + (n / 2 - y[..., None]) * up
    ray /= np.linalg.norm(ray, axis=2, keepdims=True)
    u = np.arctan2(ray[:, :, 0], ray[:, :, 1])
    v = ray[:, :, 2]
    uv = [v * 250, u * 1024 / (2 * np.pi)]
    noise = map_coordinates(sky_noise, uv, order=1, mode="grid-wrap")
    night = world != 1
    lo, hi = ([0.16, 0.48, 0.81], [0.034, 0.018, 0.14]) if night else ([1.0, 0.68, 0.3], [0.22, 0.074, 0.34])
    weight = np.exp(-np.maximum(v, 0) * 5)[..., None]
    color = np.array(hi) * (1 - weight) + np.array(lo) * weight
    color += (np.maximum(0, noise + 0.3) ** 1.3)[..., None] * (
        [0.05, 0.09, 0.16] if night else [0.27, 0.14, 0.084]
    )
    color += map_coordinates(stars, uv, order=1, mode="grid-wrap")[..., None] * (0.9 if night else 0.2)
    radius = np.arccos(
        np.clip(np.sum(ray * [0.24, 0.94, 0.24], axis=2) / np.linalg.norm([0.24, 0.94, 0.24]), -1, 1)
    )
    disk = (radius < 0.068) * 0.8 + np.exp(-radius * 10) * 0.85
    color += disk[..., None] * ([0.65, 0.94, 1] if night else [1, 0.72, 0.43])
    return color


def waves(cam, water):
    y, x = np.nonzero(water)
    eye = np.array(cam["eye"])
    forward, right, up = camera_axes(cam)
    ray = forward * cam["f"] + (x[:, None] - 232.5) * right + (232.5 - y[:, None]) * up
    distance = (-0.55 - eye[2]) / ray[:, 2]
    wx, wy, _ = (eye + distance[:, None] * ray).T
    radius = np.hypot(wx, wy)
    wind = 3.2 * wx + 9.1 * wy + 1.2 * np.sin(2.7 * wx - 1.1 * wy)
    cross = 10.8 * wx - 4.9 * wy + 0.8 * np.sin(3.6 * wy)
    rings = 14.5 * (radius - 4.76) + 0.25 * np.sin(5 * wx + wy)
    strength = 2.4 * np.exp(-np.maximum(0, radius - 4.76) / 2.8)
    wave = np.exp(1j * wind) + 0.65 * np.exp(1j * cross) + strength * np.exp(1j * rings)
    phase = np.angle(wave) * 13 / (2 * np.pi) + 13
    footprint = distance**2 * cam["f"] / (eye[2] + 0.55)
    contrast = np.exp(-((footprint / 0.18) ** 2))
    return phase, contrast


def grade(key, lit=False):
    cam = route["cameras"][key % len(route["cameras"])]
    world = key // len(route["cameras"])
    data = np.load(cache / f"view{key}.npz")
    color, depth, surface = data["color"], data["depth"], data["surface"]
    if lit:
        color = np.load(cache / f"lit{key}.npy")
    n = len(color)
    sky_px = surface == 0
    fog = np.array([[0.13, 0.31, 0.61], [1, 0.47, 0.24], [0.085, 0.29, 0.64]][world])
    mist = (1 - np.exp(-np.maximum(depth - 13, 0) * 0.054))[..., None]
    light = color * [1.18, 0.86, 1.17][world]
    light = light * (1 - mist) + mist * fog * 0.48
    bright = np.minimum(np.maximum(color - 0.72, 0), 5)
    for sigma, strength in [(4, 0.135), (17, 0.065), (44, 0.045)]:
        light += gaussian_filter(bright, (sigma * n / 466, sigma * n / 466, 0)) * strength
    rgb = np.clip((light * (2.51 * light + 0.03)) / (light * (2.43 * light + 0.59) + 0.14), 0, 1) ** 0.5
    if sky_px.any():
        rgb[sky_px] = sky(cam, n, world)[sky_px]
    t = np.linspace(-1, 1, n)
    edge = 1 - 0.12 * (t[:, None] ** 2 + t**2) ** 2
    rgb = np.clip((rgb * 1.13 - rgb.mean(2, keepdims=True) * 0.13) * edge[..., None], 0, 1)
    if n == 466:
        direct = np.load(cache / f"sweep{key}.npy")
        strength = np.clip(direct, 0, 0.85) / 0.85
        coverage = np.where(surface == 2, 1, np.where(surface == 1, 0.48, 0))
        coverage *= 1 - mist[:, :, 0] * 0.95
        peak = strength.max(2)
        rgb *= (1 + 0.285 * peak * coverage)[..., None]
        if lit:
            base = np.array(Image.open(cache / f"base{key}.png"))[89:377, 89:377]
            y, x = np.mgrid[:288, :288]
            mix = np.clip((143.5 - np.maximum(abs(x - 143.5), abs(y - 143.5))) / 18, 0, 1)
            patch = np.clip(rgb[89:377, 89:377], 0, 1) * 255
            canvas = Image.fromarray(np.uint8(base + (patch - base) * mix[..., None]))
            for row in range(8):
                canvas.crop((0, row * 36, 288, row * 36 + 36)).save(art / f"Seal{key}Row{row}.png")
            return
        curves = 1 - coverage[..., None] * (0.54 * (peak[..., None] - strength) + 0.14 * (1 - strength))
        samples = curves.reshape(-1, 16).astype(np.float32)
        sample = samples[np.random.default_rng(key).choice(len(samples), 18000, replace=False)]
        centers, _ = kmeans2(sample, 112, iter=10, minit="++", seed=4)
        codes = dither_classes(samples, centers, blue_noise((n, n)).ravel(), 0.6)
        errors = np.linalg.norm(samples - centers[codes], axis=1)
        print(key, "light RMS", np.sqrt(np.mean(errors**2) / 16), flush=True)
        water = surface == 1
        phase, contrast = waves(cam, water)
        wet = np.column_stack([samples[water.ravel()], contrast * 0.45])
        shadows, _ = kmeans2(wet, 11, iter=12, minit="++", seed=key)
        bands = dither_classes(wet, shadows, blue_noise((n, n), (32, 21))[water], 1)
        phase = np.floor(phase + blue_noise((n, n), (13, 45))[water]).astype(int) % 13
        lighting = np.vstack([centers, shadows[:, :-1]])
        json_out(f"light{key}.json", {
            "samples": np.round(lighting * 255).astype(int).T.tolist(),
            "contrast": np.round(shadows[:, -1] * 256 / 0.45).astype(int).tolist(),
        })
        indices = codes.reshape(n, n) + 1
        indices[water] = 113 + bands * 13 + phase
        encoded = Image.fromarray(canonical[indices][:, :, :3])
        for y in range(0, n, 39):
            encoded.crop((0, y, 466, min(y + 39, n))).save(art / f"Light{key}Row{y}.png")
    canvas = Image.fromarray(np.uint8(np.clip(rgb, 0, 1) * 255))
    if n == 466:
        canvas.save(cache / f"base{key}.png")
        for y in range(0, n, 39):
            canvas.crop((0, y, 466, min(y + 39, n))).save(art / f"Detail{key}Row{y}.png")
    canvas.resize((160, 160), Image.Resampling.LANCZOS).save(art / f"View{key}.png")
    depth.astype("<f4").tofile(cache / f"z{key}")
    (surface == 1).tofile(cache / f"water{key}")


def explorer():
    palettes, crops = [], []
    for page in range(24):
        poses = [np.load(cache / f"hero{4 * page + i}.npz") for i in range(4)]

        def half(name, poses=poses):
            data = np.hstack([pose[name] for pose in poses])
            return data.reshape(128, 2, 512, 2, -1).mean((1, 3))

        hdr = half("beauty")
        alpha = hdr[:, :, 3]
        solid = alpha >= 0.45
        radiance = hdr[solid, :3] / alpha[solid, None]
        radiance *= [1.1, 1.04, 1.12]
        tone = (
            np.clip(radiance * (2.51 * radiance + 0.03) / (radiance * (2.43 * radiance + 0.59) + 0.14), 0, 1)
            ** 0.48
        )
        normal = half("normal")[solid]
        normal /= np.maximum(0.01, np.linalg.norm(normal, axis=1, keepdims=True))
        ao = half("ao")[solid]
        material = np.hstack([pose["material"] for pose in poses]).reshape(128, 2, 512, 2).max((1, 3))[solid]
        features = np.column_stack([tone, normal * 0.215, ao * 0.12]).astype(np.float32)
        codes = np.zeros(len(material), np.int32)
        colors = []
        for ids, count in [
            ([1], 52),
            ([2], 40),
            ([3, 11], 40),
            ([4, 8, 9], 21),
            ([5], 18),
            ([6], 9),
            ([7, 10], 14),
        ]:
            mask = np.isin(material, ids)
            if not np.any(mask):
                continue
            samples = features[mask]
            centers, _ = kmeans2(samples, min(count, max(1, len(samples) // 10)), iter=9, minit="++", seed=page)
            codes[mask] = vq(samples, centers)[0] + 1 + len(colors)
            for c in centers:
                colors.append([ids[0], *c[:3], *(c[3:6] / 0.215), c[6] / 0.12])
        assert codes.min() and max(codes) < 256
        colors = np.array(colors)
        normals = colors[:, 4:7]
        directions, groups = kmeans2(normals, 32, iter=12, minit="++", seed=page)
        directions /= np.maximum(np.linalg.norm(directions, axis=1, keepdims=True), 0.01)
        palettes.append({"colors": colors.tolist(), "groups": groups.tolist(), "directions": directions.tolist()})
        indices = np.zeros_like(solid, dtype=np.uint8)
        indices[solid] = codes
        rows = np.where(solid)[0]
        y0, y1 = rows.min(), rows.max() + 1
        crops.append(int(y0))
        Image.fromarray(canonical[indices[y0:y1], :3]).save(art / f"Scout{page}.png")
        print("Explorer", page, len(colors), y1 - y0, flush=True)
    json_out("normals.json", palettes)
    json_out("crops.json", crops)
    json_out("mounts.json", np.load(cache / "mounts.npy").tolist())
    json_out("canonical.json", canonical[:, :3].astype(int).tolist())


if __name__ == "__main__":
    if sys.argv[1:] == ["hero"]:
        explorer()
    else:
        for world in map(int, sys.argv[1:] or range(3)):
            size = len(route["cameras"])
            for k in range(size):
                grade(world * size + k)
