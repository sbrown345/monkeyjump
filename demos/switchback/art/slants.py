"""Which slants of a flat square to photograph: those that keep its corners nearest to their places, over all that the camera sees round a lap.
A picture is laid with three corners right, the two near ones and the far left one. Its slant is where that leaves the far right one: `p` of the near edge to the right and `q` of the left edge away."""
import numpy as np

import track as T

# As in Scene.mc and App.mc.
FIRST_CUT, SIDE_CUT, LEAST_CUT, GAP_CUT = 1.8, 1.2, 0.6, 2.4
FOCAL, HIGH, BACK, CUT, FINE, MIDDLING, MOST, SEEN = 270.0, 2.5, 5.6, 2.3, 3, 6, 10, 118.0
ROOF_ACROSS, ROOF_HIGH = 0.825, 5.2
# The table the watch looks slants up in: cells for each whole p or q, the first one and how many.
FINE_Q, FROM_Q, MANY_Q = 32, 0.5, 52
TABLE_P = (50, 0.1, 46)
# For the road that begins behind the camera, whose near edge is many screens wide.
FIRST_TABLE_P = (80, 0.04, 78)
# How far across the road the camera is and how askew, with how much each counts. Off the road only the pictures of the nearest road go wrong enough to see.
ON_ROAD = [(a, off, 1.0) for a in (-3.0, 0.0, 3.0) for off in (-0.14, 0.0, 0.14)]
OFF_ROAD = [(side * a, off, 0.15) for side in (-1, 1) for a in (5.0, 7.0) for off in (-0.35, -0.12, 0.12, 0.35)]
# Pixels that a mark a metre out of place counts for, at the end of the road that is under the camera.
PHASE = 12


def slants(s):
    """p and q of squares whose corners on the screen are near left, near right, far left and far right."""
    b, d, e = (s[:, k] - s[:, 0] for k in (1, 2, 3))
    den = b[:, 0] * d[:, 1] - d[:, 0] * b[:, 1]
    den = np.where(abs(den) < 1e-6, 1e-6, den)
    return (e[:, 0] * d[:, 1] - d[:, 0] * e[:, 1]) / den, (b[:, 0] * e[:, 1] - e[:, 0] * b[:, 1]) / den


def stretches(p, q):
    """How much farther the right side and the far side are, less 1: p is (1 + right) / (1 + right + far), and q (1 + far) / the same."""
    s = 1 / (p + q - 1)
    return p * s - 1, q * s - 1


def ahead(node):
    """The sections in sight, as Scene.walk finds them."""
    at, out, far = (node // 2 * 2 - 2) % T.N, [], 0.0
    for j in range(MOST):
        out.append(at)
        at = at + 2 if j + 1 < FINE else (at // 4 + 1) * 4 if j + 1 < MIDDLING else (at // 8 + 1) * 8
        far = 8 * j if j < FINE else far + (16 if j < MIDDLING else 32)
        if far > SEEN:
            break
        at %= T.N
    return out


def first_cut(c):
    """The part of a piece of road that lies behind the camera, for corners as in seen(). Both sides lose the same, so that what is left is a square seen in perspective too."""
    (ax, az, _), (bx, bz, _), (dx, dz, _), (ex, ez, _) = c
    k = max((FIRST_CUT - az) / (dz - az), (SIDE_CUT - bz) / (ez - bz))
    if k <= 0:
        return 0
    ax, az, bx, bz = ax + (dx - ax) * k, az + (dz - az) * k, bx + (ex - bx) * k, bz + (ez - bz) * k
    # The depth of its near edge in the middle of the view, which must stay below the screen.
    middle = az - ax * (bz - az) / (bx - ax) if abs(bx - ax) > 0.1 else az
    if middle > GAP_CUT:
        k = max(k - (middle - GAP_CUT) / (dz - (c[0][1])), (LEAST_CUT - c[0][1]) / (dz - c[0][1]), (LEAST_CUT - c[1][1]) / (ez - c[1][1]), 0)
    return k


def seen(ribbon, kind):
    """The screen corners of every flat square in sight: `first` for half a piece of road that begins behind the camera, `near` for half of any other, `far` for a whole one and `roof`.
    Then for each how much of it lies behind the camera, how far off its corners are, and how much it counts."""
    out, hidden, depths, weights = [], [], [], []
    right, bank, n = T.RIGHT, T.BANK, T.N
    roof = T.scenery()[3]
    for node in range(n):
        first = (node - 1) % n
        for a, (across, off, weight) in enumerate(ON_ROAD + (OFF_ROAD if kind == "first" else [])):
            # Between two nodes too: how far past the first one goes round the four quarters.
            past, on = ((node + a) % 4) / 4, (node + 1) % n
            # Measured under a driver: the camera lags behind a bend, by about this many metres.
            way = T.HEADING[node] + off - 1.5 * T.BEND[node] + past * T.BEND[node] * T.LENGTH / n
            f, r = np.array([np.sin(way), np.cos(way)]), np.array([np.cos(way), -np.sin(way)])
            eye = T.P[node] * (1 - past) + T.P[on] * past + across * right[node] - BACK * f
            up = T.HEIGHT[node] * (1 - past) + T.HEIGHT[on] * past + across * bank[node] + HIGH
            nodes = ahead(first)
            for k in range(len(nodes) - 1):
                i, j = nodes[k], nodes[k + 1]
                if kind == "roof" and not roof[i // 2] or kind in ("near", "first") and k >= FINE or kind == "far" and k < FINE:
                    continue
                sides = {"near": ((0, -1), (0, 1)), "first": ((0, -1), (0, 1)), "far": ((-1, 1),), "roof": ((-ROOF_ACROSS, ROOF_ACROSS),)}[kind]
                for side in sides:
                    c = []
                    for at in (i, j):
                        for q in side:
                            d = T.P[at] + q * ribbon * right[at] - eye
                            lift = ROOF_HIGH if kind == "roof" else q * ribbon * bank[at]
                            c.append(np.array([d @ r, d @ f, T.HEIGHT[at] + lift - up]))
                    if c[2][1] < CUT or c[3][1] < CUT:
                        continue
                    cut = 0
                    if kind in ("near", "first"):
                        cut = first_cut(c)
                        if (cut > 0) != (kind == "first"):
                            continue
                        c[0], c[1] = c[0] + (c[2] - c[0]) * cut, c[1] + (c[3] - c[1]) * cut
                    for near, far in ((0, 2), (1, 3)):
                        if c[near][1] < CUT and cut == 0:
                            c[near] = c[near] + (c[far] - c[near]) * (CUT - c[near][1]) / (c[far][1] - c[near][1])
                    s = np.array([(233 + p[0] * FOCAL / p[1], 186 - p[2] * FOCAL / p[1]) for p in c])
                    if s[:, 0].max() > 0 and s[:, 0].min() < 466 and s[:, 1].min() < 466 and s[:, 1].max() > 0 and (kind == "roof" or (s[2:, 1] < s[:2, 1]).any()):
                        out.append(s)
                        hidden.append(cut)
                        depths.append([v[1] for v in c])
                        weights.append(weight)
    s = np.array(out)
    p, q = slants(s)
    # The pictures look the same from both ends, so the far edge is never the longer one.
    turn = p > 1
    s[turn] = s[turn][:, [2, 3, 0, 1]]
    return s, np.array(hidden), np.array(depths), np.array(weights)


def choose(many, ribbon, kind):
    """The best `many` slants, and for each cell of the table which of them to use."""
    s, hidden, depths, weights = seen(ribbon, kind)
    fine, start, columns = FIRST_TABLE_P if kind == "first" else TABLE_P
    p, q = slants(s)
    column, row = np.round((p - start) * fine), np.round((q - FROM_Q) * FINE_Q)
    keep = (column >= 0) & (column < columns) & (row >= 0) & (row < MANY_Q) & (p + q > 1.02)
    print(f"{kind}: {len(s)} squares, {(~keep).mean():.1%} out of the table")
    s, p, q, hidden, depths, weights = s[keep], p[keep], q[keep], hidden[keep], depths[keep], weights[keep]
    # The watch knows only the cell, so all in a cell share a picture.
    cell = (row * columns + column)[keep].astype(int)
    grid = np.array([(start + i / fine, FROM_Q + k / FINE_Q) for k in range(MANY_Q) for i in range(columns)])
    whole = grid.sum(1) > 1.02
    # A corner of the road that has gone behind the camera is drawn as half of a square seen from right above.
    flat = np.hypot(*(grid - 1).T) < 0.03
    near, away = s[:, 1] - s[:, 0], s[:, 2] - s[:, 0]
    cost = np.empty((len(s), len(grid)), np.float32)
    for n, (a, b) in enumerate(grid):
        cost[:, n] = np.minimum(np.hypot(*((p - a)[:, None] * near + (q - b)[:, None] * away).T), 60) ** 1.5
    cells = np.zeros((len(grid), len(grid)))
    if kind != "first":
        np.add.at(cells, cell, cost * weights[:, None])
    # How much of the texture lies behind the camera goes with the slant, nearly.
    some = np.bincount(cell, minlength=len(grid))
    behind = np.bincount(cell, hidden, len(grid)) / np.maximum(some, 1)
    if kind == "first":
        used = np.flatnonzero(some)
        for n in np.flatnonzero(some == 0):
            behind[n] = behind[used[((grid[used] - grid[n]) ** 2).sum(1).argmin()]]
        # The watch moves the near edge to where the picture has it, so that only the far side is out of place, and the marks.
        moved = (grid[None, :, 0] - p[:, None]) * depths[:, 3:]
        near_left = depths[:, :1] + moved
        miss = abs(q[:, None] - grid[None, :, 1]) * np.hypot(*away.T)[:, None]
        slip = 8 * abs(hidden[:, None] + moved / 8 - behind[None])
        cost = np.where((near_left > LEAST_CUT) & (near_left < GAP_CUT), miss, 60 + miss) ** 1.5 + (slip * PHASE) ** 1.5
        np.add.at(cells, cell, (cost * weights[:, None]).astype(np.float32))
    if kind == "near":
        cells[flat] += 1e4 * np.hypot(*(grid - 1).T)
    # Cells nobody saw take the nearest slants.
    cells += 1e-2 * ((grid[:, None] - grid[None]) ** 2).sum(2)
    cells[:, ~whole] = 1e12
    best, chosen = np.full(len(grid), np.inf), []
    for _ in range(many):
        total = np.minimum(best[:, None], cells).sum(0) if chosen else cells.sum(0)
        chosen.append(int(total.argmin()))
        best = np.minimum(best, cells[:, chosen[-1]])
    for _ in range(3):
        for k in range(many):
            rest = cells[:, chosen[:k] + chosen[k + 1:]].min(1)
            chosen[k] = int(np.minimum(rest[:, None], cells).sum(0).argmin())
    chosen = sorted(set(chosen))
    pick = cells[:, chosen].argmin(1)
    took = (np.arange(len(s)), np.array(chosen)[pick[cell]])
    if kind == "first":
        cost, slip = miss ** 1.5, slip[took]
    miss = cost[took] ** (1 / 1.5)
    for where, on in ("on the road", weights == 1), ("off it", weights < 1):
        if on.any():
            print(f"  {len(chosen)} pictures: the last corner misses by {np.median(miss[on]):.1f} px {where}, p95 {np.percentile(miss[on], 95):.1f}, p99 {np.percentile(miss[on], 99):.1f}")
    if kind == "first":
        print(f"  the marks are {np.median(slip):.2f} m from their places, p95 {np.percentile(slip, 95):.2f}, at the camera's end")
    return [(*(float(v) for v in grid[k]), round(float(behind[k]), 4)) for k in chosen], [int(v) for v in pick]


if __name__ == "__main__":
    from concurrent.futures import ProcessPoolExecutor

    with ProcessPoolExecutor(6) as pool:
        list(pool.map(choose, (32, 40, 48), (8.0,) * 3, ("first", "first", "first")))
