"""How far back to stand for each photograph of a corridor ring.

Plain walls get a photograph for every stride near you, so those are never stretched. Arches and candles are thin, and a thin
thing can be stretched a long way before it looks wrong, so they need only a few.
"""
HALF, FOCAL = 0.6, 233.0
STRIDES_PER_CELL = 48
FIRST, LAST = -20 / STRIDES_PER_CELL, 5.9
STRETCH_FROM = 60 / STRIDES_PER_CELL
NEAR_JUMP, FAR_JUMP = 4.0, 1.0
THIN = {"arch": (0.1, dict(near=0.0, far=0.2, reach=0.4)), "candle": (0.06, dict(near=0.0, far=0.12, reach=0.42))}
THIN_FROM, THIN_JUMP = 0.2, 2.0


def zoom(z, z0, middle=None):
    """How much larger to draw a ring at z when its picture was taken from z0. A wall is exact where it touches the screen's edge, a thin thing in its middle."""
    pin = max(z, HALF) if middle is None else z + middle
    return (z0 - z + pin) / pin


def jump(z, z0, near=0.0, far=1.0, reach=HALF, middle=None):
    """The most any visible point of a shape is out, in pixels of a 466 pixel screen. It lies from near to far, and comes this close to the middle."""
    worst = 0.0
    for i in range(41):
        u = near + i / 40 * (far - near)
        if z + u >= reach:
            worst = max(worst, reach * FOCAL * abs(zoom(z, z0, middle) / (z0 + u) - 1 / (z + u)))
    return worst


def allowed(z):
    """Walls near you rush past and hide a jump. The far end hardly moves, so there it shows."""
    return NEAR_JUMP if z <= 0.7 else max(FAR_JUMP, NEAR_JUMP * (0.7 / z) ** 2)


def ring_side(z):
    """How many pixels wide to keep a picture: half the screen's sharpness close up, all of it at the far end."""
    if z < HALF:
        return round(FOCAL)
    shown = 2 * FOCAL * HALF / z
    return 2 * round(max(shown / 2, min(shown, 150)) / 2)


def stretched(start, most, **shape):
    all_ = [start]
    while all_[-1] < LAST:
        z, step = all_[-1], 0.5
        while jump(z, z + step, **shape) > most(z):
            step *= 0.97
        all_.append(round(z + step, 4))
    return all_


def strides(first, end):
    return [i / STRIDES_PER_CELL for i in range(round(first * STRIDES_PER_CELL), round(end * STRIDES_PER_CELL))]


RINGS = {"plain": strides(FIRST, STRETCH_FROM) + stretched(STRETCH_FROM, allowed)}
for name, (middle, shape) in THIN.items():
    RINGS[name] = stretched(THIN_FROM, lambda z: THIN_JUMP, middle=middle, **shape)

# The hall behind a doorway: where the camera stood, and where each layer starts and ends. A layer runs on a little under the next.
HALL_FROM = 0.52
HALL_CUTS = ((0.0, 2.9), (2.5, 6.4), (6.0, 11.4), (11.0, 200.0))
HALL_MIDDLES = (1.7, 4.2, 8.0, 15.5)
HALL_SIDES = (256, 360, 466, 466)
