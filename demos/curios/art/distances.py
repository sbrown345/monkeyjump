"""How far back to stand for each photograph of a corridor ring, so that going from one to the next never moves a wall far."""
HALF, DEEP, FOCAL = 0.6, 1.0, 233.0
FIRST, LAST = -0.7, 7.2


def zoom(z, z0):
    """How much larger to draw a ring at z when its picture was taken from z0. What touches the screen's edge stays exact."""
    pin = max(0.0, HALF - z)
    return (z0 + pin) / (z + pin)


def jump(z, z0):
    """The most a point on the visible wall is out, in pixels of a 466 pixel screen."""
    worst = 0.0
    for i in range(41):
        u = i / 40 * DEEP
        if z + u >= HALF:
            worst = max(worst, HALF * FOCAL * abs(zoom(z, z0) / (z0 + u) - 1 / (z + u)))
    return worst


def distances(most):
    all_ = [FIRST]
    while all_[-1] < LAST:
        z, step = all_[-1], 0.5
        while jump(z, z + step) > most:
            step *= 0.97
        all_.append(round(z + step, 4))
    return all_


RINGS = distances(4.0)

# The hall behind a doorway: where the camera stood, and where each layer starts and ends. A layer runs on a little under the next.
HALL_FROM = 0.52
HALL_CUTS = ((0.0, 2.9), (2.5, 6.4), (6.0, 11.4), (11.0, 200.0))
HALL_MIDDLES = (1.7, 4.2, 8.0, 15.5)
HALL_SIDES = (256, 360, 466, 466)
