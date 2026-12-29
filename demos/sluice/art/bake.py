# /// script
# dependencies = ["numpy", "pillow", "scipy"]
# ///
"""Paints Sluice's walls, then bakes it with kitbake.py.

uv run demos/sluice/art/bake.py [part or level number ...]
"""
import sys

import numpy as np

import kitbake as tools
import plan
import walls

# Outside of the guard, as each of the tools' own processes may start by running this file.
# So many colours of lamp need more rows of tints, and one is only 8 numbers.
tools.LEVELS = 16
tools.BOOK_FILES = 8
lamps_at = tools.light_at


def light_at(x, y, moon=1.0):
    """The lamps' light, and the coolant's round the tank."""
    out = lamps_at(x, y, moon)
    if plan.in_tank(x, y):
        out = out + plan.COOLANT_LIGHT * np.clip(plan.off_walkway(np.array(x), np.array(y)) + 0.6, 0, 1)
    return np.clip(out, 0, 1)


tools.light_at = light_at
edge_over = tools.edge_over


def edge_in(x, y, side):
    """The tank's walls go on over its low ways out, and not the hall's."""
    return [("slabup" if part == "upper" and plan.in_tank(x, y) else part, *rest) for part, *rest in edge_over(x, y, side)]


tools.edge_over = edge_in

def bubbles():
    """Eight places well off the walkway, spread out."""
    rng, out = np.random.default_rng(3), []
    while len(out) < 8:
        x, y = rng.uniform(13.6, 24.4), rng.uniform(2.6, 11.4)
        if plan.off_walkway(np.array(x), np.array(y)) > 0.4 and all(np.hypot(x - a, y - b) > 2.6 for a, b in out):
            out.append([round(x, 2), round(y, 2)])
    return out


if __name__ == "__main__":
    if not sys.argv[1:] or {*sys.argv[1:]} & {*plan.NAMES}:
        walls.main()
    tools.main(sys.argv[1:])
    rows = ",\n    ".join(f"[{float(ax)}, {float(ay)}, {float(bx)}, {float(by)}, {float(half)}]" for (ax, ay), (bx, by), half in plan.WALKWAY)
    (plan.APP / "source" / "Walkway.mc").write_text(f"""// Written by art/bake.py.
import Toybox.Lang;

// The tank, from west, south to east, north.
const TANK = {list(plan.TANK)} as Array<Number>;
// The walkway over it: from one place to another, and half its width.
const WALKWAY = [
    {rows}
] as Array<Array<Float> >;
// Where bubbles rise in the coolant.
const BUBBLES = {bubbles()} as Array<Array<Float> >;
const SECRET = {list(plan.SECRET)} as Array<Number>;
const LIFT = {list(plan.LIFT)} as Array<Number>;
// What the lift goes up to, from west, south to east, north.
const LEDGE = {list(plan.LEDGE)} as Array<Number>;
const PRESS = {list(plan.PRESS)} as Array<Number>;
// These reach the roof, each from west, south to east, north.
const VATS = {[list(v) for v in plan.VATS]} as Array<Array<Number> >;
// The way between the rooms, from west, south to east, north, whose lamp is failing.
const PASSAGE = [10, 7, 13, 8] as Array<Number>;
""")
