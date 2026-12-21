import numpy as np
from PIL import Image
from scipy.cluster.vq import kmeans2
from scipy.ndimage import gaussian_filter

from grade import art, blue_noise, cache, camera_axes, canonical, dither_classes, grade, json_out, route


def transmission(world, x, z):
    if world == 0:
        r = np.hypot(x, z - 3.98)
        a = np.arctan2(z - 3.98, x)
        ring = np.floor(r / 0.235).astype(int)
        pane = np.floor(a * 40 / np.pi).astype(int)
        colors = np.array([[1, .58, .1], [1, .08, .25], [.37, .1, 1], [.1, .3, 1],
                           [.04, .94, 1], [1, .07, .64], [1, .08, .25], [.1, .36, 1]])
        tint = colors[ring % 8]
        tint[pane % 5 == 2] = [1, .81, .38]
        return tint * ((r < 1.81) & (np.abs(np.sin(8 * a)) > .24) & (r % .235 < .205))[..., None]
    if world == 1:
        r = np.hypot(x, z - 3.47)
        rays = np.maximum(0, np.cos(np.arctan2(z - 3.47, x) * 10)) ** 4
        return (np.exp(-r * r * 1.1) * (.27 + 1.9 * rays))[..., None] * [1, .49, .09]
    tier = np.floor(z / 1.33)
    w = 1.52 - .21 * tier
    window = (tier >= 0) & (tier < 4) & (np.abs(x) < .74 * w) & (z % 1.33 > .2) & (z % 1.33 < .96)
    bars = np.abs(np.sin(x * np.pi / (.17 * np.maximum(.7, w)))) ** 4
    return (window * bars)[..., None] * [1, .22, .075]


def volume(key):
    world, angle = divmod(key, len(route["cameras"]))
    cam = route["cameras"][angle]
    eye = np.array(cam["eye"])
    forward, right, up = camera_axes(cam)
    y, x = np.mgrid[89:377, 89:377]
    ray = forward + ((x[..., None] - 232.5) * right + (232.5 - y[..., None]) * up) / cam["f"]
    depth = np.load(cache / f"view{key}.npz")["depth"][89:377, 89:377]
    edge = np.clip((144 - np.maximum(abs(x - 232.5), abs(y - 232.5))) / 22, 0, 1)
    side = -1 if eye[1] < 0 else 1
    if world == 2 and abs(eye[0]) > abs(eye[1]):
        ray = ray[..., [1, 0, 2]]
        eye = eye[[1, 0, 2]]
        side = 1 if eye[1] > 0 else -1
    plane = 1.13 if world == 2 else 0
    images = []
    # Sample only the air between the camera and the first surface in the Cycles depth pass.
    stride = 3
    for sun in route["lights"]:
        def sample(p):
            xx, yy, zz = p.transpose(2, 0, 1)
            distance = side * yy - plane
            u = xx + distance * sun[0] * .83
            v = zz + distance * (.84 + .25 * sun[1])
            return transmission(world, u, v) * np.where(distance > 0, np.exp(-abs(distance) * .19), 0)[..., None]

        fog = np.zeros((96, 96, 3))
        for t in np.arange(5.5, 16, .19):
            point = eye + ray[::stride, ::stride] * t
            fog += sample(point) * (depth[::stride, ::stride] > t)[..., None] * .19
        haze = np.array(Image.fromarray(np.uint8(np.clip(fog * 68, 0, 255))).resize((288, 288), Image.Resampling.BILINEAR))
        hit = eye + ray * np.minimum(22, depth[..., None])
        splash = sample(hit) * (depth < 22)[..., None]
        light = haze * (.76 if world == 1 else .96) + gaussian_filter(splash, (1.1, 1.1, 0)) * 98
        images.append(np.minimum(light, 160) * edge[..., None])
    samples = np.stack(images, axis=2).reshape(-1, 48).astype(np.float32)
    active = samples.max(axis=1) > 3
    rng = np.random.default_rng(key)
    train = samples[rng.choice(np.flatnonzero(active), 7500)]
    centers, _ = kmeans2(train, 126, iter=8, minit="++", seed=key)
    centers = np.vstack([np.zeros(48), centers])
    noise = blue_noise(edge.shape).ravel()
    codes = np.zeros(len(samples), dtype=int)
    codes[active] = dither_classes(samples[active], centers, noise[active], .9)
    encoded = Image.fromarray(canonical[codes.reshape(edge.shape) + 1][:, :, :3])
    for row in range(6):
        encoded.crop((0, row * 48, 288, row * 48 + 48)).save(art / f"Ray{key}Row{row}.png")
    ramps = []
    for a in np.linspace(0, 15, 46):
        lo = min(int(a), 14)
        colors = centers.reshape(-1, 16, 3)
        ramp = colors[:, lo] + (a - lo) * (colors[:, lo + 1] - colors[:, lo])
        r, g, b = (np.round(ramp).astype(int) & [248, 252, 248]).T
        ramps.append(((r << 16) | (g << 8) | b).tolist())
    json_out(f"rays{key}.json", ramps)
    print(key, active.sum(), np.max(samples), flush=True)


for key in range(0, 3 * len(route["cameras"]), route["arc"]):
    grade(key, True)
    volume(key)
