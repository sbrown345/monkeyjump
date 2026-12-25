"""Which slants of the road to photograph: those that bend its edges least at the joints, over all that the camera sees round a lap."""
import numpy as np

import family as F
import track as T

# As in Scene.mc and App.mc.
FOCAL, HIGH, BACK, CUT, FINE = 270.0, 2.5, 5.6, 2.3, 3
# The table the watch looks slants up in: its step, and its cells to each side and away.
STEP, MOST_G, MOST_H = 0.05, 20, 30


def fitted(g, h, wide, high, centre):
    """How far each corner lands from its place, for a picture with these slants: a 4 by 4 matrix over the places."""
    c = F.corners(g / F.STEP, h / F.STEP, wide, high)
    w = np.array([1e3, 1, 1e3, 1])[:, None] if centre else np.ones((4, 1))
    return np.eye(4) - c @ (np.linalg.pinv(c * w) * w.T)


def slants(s):
    """g and h, in ln, of quads whose corners on the screen are near left, near right, far left and far right."""
    a, b, d, e = s[:, 0], s[:, 1], s[:, 2], s[:, 3]
    p, q, r = b - e, d - e, a - b + e - d
    den = p[:, 0] * q[:, 1] - q[:, 0] * p[:, 1]
    den = np.where(abs(den) < 1e-6, 1e-6, den)
    return np.log(np.maximum(1 + (r[:, 0] * q[:, 1] - q[:, 0] * r[:, 1]) / den, 0.05)), np.log(np.maximum(1 + (p[:, 0] * r[:, 1] - r[:, 0] * p[:, 1]) / den, 0.05))


def seen(ribbon):
    """The screen corners of every half piece of road near the camera."""
    out = []
    right, bank, n = T.RIGHT, T.BANK, T.N
    for node in range(0, n, 1):
        for across in (-3.0, 0.0, 3.0):
            for off in (-0.14, 0.0, 0.14):
                way = T.HEADING[node] + off
                f, r = np.array([np.sin(way), np.cos(way)]), np.array([np.cos(way), -np.sin(way)])
                eye = T.P[node] + across * right[node] - BACK * f
                up = T.HEIGHT[node] + across * bank[node] + HIGH
                first = ((node - 1) // 2 * 2 - 2) % n
                for k in range(FINE):
                    i, j = (first + 2 * k) % n, (first + 2 * k + 2) % n
                    for side in (-1, 1):
                        c = []
                        for at in (i, j):
                            for q in (0, side * ribbon):
                                d = T.P[at] + q * right[at] - eye
                                c.append(np.array([d @ r, d @ f, T.HEIGHT[at] + q * bank[at] - up]))
                        if c[2][1] < CUT or c[3][1] < CUT:
                            continue
                        for near, far in ((0, 2), (1, 3)):
                            if c[near][1] < CUT:
                                c[near] = c[near] + (c[far] - c[near]) * (CUT - c[near][1]) / (c[far][1] - c[near][1])
                        s = np.array([(233 + p[0] * FOCAL / p[1], 186 - p[2] * FOCAL / p[1]) for p in c])
                        if s[:, 0].max() > 0 and s[:, 0].min() < 466 and s[2:, 1].min() < 466:
                            out.append(s)
    s = np.array(out)
    g, h = slants(s)
    # The pictures look the same from both ends, so h is never below 0.
    turn = h < 0
    s[turn] = s[turn][:, [2, 3, 0, 1]]
    return s


def choose(many, wide, high, ribbon):
    """The best `many` slants, and for each cell of the table which of them to use."""
    s = seen(ribbon)
    g, h = slants(s)
    keep = (abs(g) < STEP * MOST_G) & (h < STEP * MOST_H)
    s, g, h = s[keep], g[keep], h[keep]
    grid = [(i * STEP, k * STEP) for i in range(-MOST_G, MOST_G + 1) for k in range(MOST_H + 1)]
    cost = np.empty((len(s), len(grid)), np.float32)
    for n, (a, b) in enumerate(grid):
        miss = np.einsum("ij,njk->nik", fitted(a, b, wide, high, True), s)
        cost[:, n] = np.minimum(np.hypot(miss[..., 0], miss[..., 1]).max(1), 60) ** 1.5
    # The watch knows only the cell, so all in a cell share a picture.
    cell = (np.round(g / STEP).astype(int) + MOST_G) * (MOST_H + 1) + np.round(h / STEP).astype(int)
    cells = np.zeros((len(grid), len(grid)))
    np.add.at(cells, cell, cost)
    # Cells nobody saw take the nearest slants.
    p = np.array(grid)
    cells += 1e-3 * ((p[:, None] - p[None]) ** 2).sum(2)
    best, chosen = np.full(len(grid), np.inf), []
    for _ in range(many):
        total = np.minimum(best[:, None], cells).sum(0) if chosen else cells.sum(0)
        chosen.append(int(total.argmin()))
        best = np.minimum(best, cells[:, chosen[-1]])
    for _ in range(3):
        for k in range(many):
            rest = cells[:, chosen[:k] + chosen[k + 1:]].min(1)
            chosen[k] = int(np.minimum(rest[:, None], cells).sum(0).argmin())
    chosen.sort()
    pick = cells[:, chosen].argmin(1)
    miss = cost[np.arange(len(s)), np.array(chosen)[pick[cell]]] ** (1 / 1.5)
    print(f"{len(s)} pieces of road: corners miss by {np.median(miss):.1f} px, p95 {np.percentile(miss, 95):.1f}")
    return [grid[k] for k in chosen], [int(v) for v in pick]


def even(pairs):
    """The table for pictures at even steps."""
    p = np.array(pairs) * F.STEP
    return [int(((p - (i * STEP, k * STEP)) ** 2).sum(1).argmin()) for i in range(-MOST_G, MOST_G + 1) for k in range(MOST_H + 1)]


if __name__ == "__main__":
    for many in (56, 64, 72):
        choose(many, 96, 72, 8.0)
