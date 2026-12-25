"""The hall's parts, in the black stone and embers of the level with the runes. They are rendered by parts.py."""
import math

import parts as P
import plan as K
from cellar import in_a_row

HIGH = K.height("nave")


def materials():
    P.material("moonlit", (0.50, 0.72, 0.95), glow=0.85)
    P.material("lead", (0.10, 0.11, 0.14), 0.6)
    P.material("bronze", (0.62, 0.42, 0.22), 0.4, 0.5)


def blocks(x0, x1, z0, z1, wide, tall, near=0.02):
    """Rows of dark blocks, every other one half a block along."""
    rows = round((z1 - z0) / tall)
    for row in range(rows):
        x = x0 - (wide / 2 if row % 2 else 0)
        i = 0
        while x < x1 - 0.01:
            a, b = max(x0, x), min(x1, x + wide)
            if b - a > 0.02:
                P.box(a + 0.008, b - 0.008, z0 + row * tall + 0.008, z0 + (row + 1) * tall - 0.008, near + 0.012 * ((row * 5 + i * 3) % 3), 0.09, "obsidian", 0.014)
            x, i = x + wide, i + 1


def pier(x0, x1):
    """A flat pillar up the whole wall, which lines up with the next wall's."""
    P.box(x0, x1, 0, HIGH, -0.05, 0.08, "obsidian", 0.02)
    P.box(x0, x1, 0, 0.16, -0.07, 0.08, "slate", 0.015)


def sill(wide):
    P.box(0, wide, 0, 0.1, -0.04, 0.08, "slate", 0.012)
    P.box(0, wide, 0.1, 0.13, -0.01, 0.08, "ember", 0)


def nave():
    P.box(0, 1, 0, HIGH, 0.08, 0.1, "dark", 0)
    blocks(0.1, 0.9, 0.13, HIGH, 0.4, 0.237)
    sill(1)
    for x0, x1 in ((0, 0.1), (0.9, 1)):
        pier(x0, x1)
    # A tall slot with a fire far behind it.
    P.box(0.38, 0.62, 0.5, 1.72, -0.02, 0.08, "slate", 0.012)
    P.box(0.43, 0.57, 0.56, 1.66, -0.03, 0.0, "lava", 0)
    for i in range(5):
        P.box(0.42, 0.58, 0.74 + i * 0.2, 0.77 + i * 0.2, -0.045, 0.0, "obsidian", 0.004)


def window():
    """A window two squares wide, with a pointed top."""
    P.box(0, 2, 0, HIGH, 0.08, 0.1, "dark", 0)
    blocks(0.1, 1.9, 0.13, HIGH, 0.45, 0.237, 0.03)
    sill(2)
    for x0, x1 in ((0, 0.1), (1.9, 2)):
        pier(x0, x1)
    foot, spring, half = 0.42, 1.35, 0.62
    edge = lambda z: half if z < spring else half * math.sqrt(max(0, 1 - ((z - spring) / 0.85) ** 1.7))
    rows = 36
    for i in range(rows):
        z = foot + (spring + 0.85 - foot) * i / rows
        z1 = z + (spring + 0.85 - foot) / rows
        wide = edge((z + z1) / 2)
        P.box(1 - wide - 0.09, 1 + wide + 0.09, z, z1 + 0.002, -0.03, 0.03, "slate", 0)
        P.box(1 - wide, 1 + wide, z, z1 + 0.002, -0.036, 0.0, "moonlit", 0)
    for x in (0.72, 1.0, 1.28):
        P.box(x - 0.02, x + 0.02, foot, spring + (0.75 if x == 1 else 0.5), -0.06, 0.0, "lead", 0)
    for z in (0.75, 1.08, 1.41, 1.72):
        P.box(1 - edge(z), 1 + edge(z), z - 0.014, z + 0.014, -0.055, 0.0, "lead", 0)
    P.box(0.28, 1.72, foot - 0.08, foot, -0.07, 0.05, "slate", 0.012)


def lancet():
    window()
    P.squeezed()


def balusters():
    """The gallery's edge and its railing, with nothing between the bars."""
    P.box(0, 1, 0, 0.1, -0.02, 0.02, "slate", 0.01)
    P.box(0, 1, 0.39, 0.46, -0.03, 0.03, "bronze", 0.012)
    for i in range(3):
        P.box(i / 3 + 1 / 6 - 0.022, i / 3 + 1 / 6 + 0.022, 0.1, 0.4, -0.012, 0.012, "bronze", 0)
    for x0, x1 in ((0, 0.05), (0.95, 1)):
        P.box(x0, x1, 0, 0.5, -0.035, 0.035, "slate", 0.01)


def flank():
    """The side of the steps, which go up to the right over three squares, with the rail that the app draws from their other side. It ends below the gallery's height, where the gallery's own goes on."""
    run, rise = 3 / K.STEPS, 1.5 / K.STEPS
    turn = -math.atan2(rise, run)
    along = P.box(0.1, 2.12, 0.4, 0.45, -0.03, 0.0, "bronze", 0)
    along.rotation_euler.y = turn
    along.location = (1.1, along.location.y, 0.55 + 0.42)
    P.box(2 * run - 0.02, 2 * run + 0.02, 2 * rise, 2 * rise + 0.42, -0.02, 0.0, "bronze", 0)
    for i in range(K.STEPS):
        x0, top = (i + 0.5) * run, (i + 1) * rise
        x1 = min(3.02, x0 + run)
        P.box(x0, x1, top - 0.05, top, -0.02, 0.0, "slate", 0.006)
        for n in range(i + 1):
            P.box(x0 + 0.005, x1 - 0.005, n * rise + 0.005, min((n + 1) * rise, top - 0.05) - 0.005, -0.012 + 0.004 * ((i * 3 + n) % 3), 0.004, "obsidian", 0.008)
        P.box(x0 + 0.1, x1 - 0.1, top - 0.12, top - 0.09, -0.016, 0.0, "ember", 0)
    P.squeezed(3)


def naves():
    in_a_row(nave, 3)


def runes():
    in_a_row(P.rune, 3)


def railing():
    in_a_row(balusters, 3)


def cliff():
    """The wall below and the one over it, three squares of each."""
    nave()
    P.moved(0, 1.5)
    in_a_row(P.rune, 3)


def casement():
    """A window, and the two squares of wall that are below it."""
    window()
    P.moved(-1, 1.5)
    P.rune()
    P.moved(1, 0)
    P.rune()
    P.squeezed()
