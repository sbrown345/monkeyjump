"""What every app of this engine shares: measurements, slants and how a map is read. Each app's plan.py adds its parts and levels. Everything is in squares, one wall part wide."""
import math

# North is up. A capital that names a part is a solid square with that part on its sides.
# . floor  ~ goo, or water in the cellar  X way out  D door  R red door  c crate  @ start
# d drone  b brute  w warden  h health  a ammo  k red key  r rockets
# L door the trap opens  K cracked wall  o barrel  C container  W wall of the yard  F wall of the building beyond it  Q two containers on each other
# A cellar wall  E one with an arch  f brazier
# Which corner of a square cut in half is solid.
SLANTED = {"◥": (1, 1), "◣": (-1, -1), "◤": (-1, 1), "◢": (1, -1)}
MONSTERS = "dbw"
ITEMS = "hakr"

EYE = 0.64
# How high the open wagon of a train is, whose sides and the closed one's are of one part.
DECK = 0.3
# The most the view tips, by how far that is for each square ahead: 25 degrees.
STEEPEST_TIP = 0.466
WALL = 1.5
# A crate is as tall as the eye, so its top never shows.
HEIGHTS = {}
# How much higher a raised square is, and how far up the wall behind the yard goes.
RAISED = 1.0
# A flight's steps, and the pictures that they are laid with, by their width and height.
STEPS = 6
TREAD, RISER = (96, 32), (96, 20)
# The lantern's light falls by this power of the distance. Between a wall's ends it then falls by how many times farther one is, which its slant says, so the pictures hold it.
FALL = 0.62

STEP = 0.14
MOST = 10
SLANTS = [math.exp(k * STEP) for k in range(-MOST, MOST + 1)]
# The renders are made this size, and each is kept in three. A draw costs more from a picture over 4,096 pixels.
WIDE = 72
TALL = 120
SIZES = [(72, 120), (48, 80), (24, 40)]
# How many more rows the largest picture of a very tall part has.
DETAIL = {}
# The pictures of what light from one side catches, for every second slant.
LIT_SIZE = (64, 64)
LIT_EVERY = 2

# The whole way round, by half the screen's height.
SKY = (1024, 114)

FLOOR_PIXELS = 40
CEILING_PIXELS = 32
RAISED_PIXELS = 32


def height(part):
    return HEIGHTS.get(part, WALL)


def tall(part, full=TALL):
    return round(full * min(1, height(part) / WALL) * (DETAIL.get(part, 1) if full == TALL else 1))


def rows(level):
    """The map from south to north, so that rows[y][x] is the square at x, y."""
    return level["map"].split()[::-1]


def zones(level):
    """How high each square is, in the same order."""
    wide, high = len(rows(level)[0]), len(rows(level))
    return level["zones"].strip("\n").split("\n")[::-1] if "zones" in level else [" " * wide] * high


# What an app can have its own way, by the same names in its plan.py.
LAMP = {"white": ([0.85, 0.8, 0.7], [1.0, 0.98, 0.9]), "red": ([1.0, 0.35, 0.2], [1.0, 0.45, 0.3]), "green": ([0.45, 0.95, 0.5], [0.7, 1.0, 0.7])}
ROUND_LAMPS = False
# Of a door's threshold, then of a red one's, and of a floor's rim. Then the way out: behind the rings, and those.
STRIPES, RIM_STRIPE = ([0.7, 0.52, 0.1], [0.8, 0.08, 0.06]), [0.95, 0.68, 0.12]
EXIT_RINGS = [0.05, 0.12, 0.17], [0.35, 0.95, 1.0]
# Whether the way out of a level with a lantern is a hatch, and not the rings.
WOODEN_HATCH = True
# In a hall whose walls have a loft over them, the part that two squares of a wall and its loft are from afar, and that loft.
STACKS = {}
# Whether each square's books are one long list, which takes four fifths of the memory and is cut up one at a time.
PACKED = False
# Whether its levels have a script, which `story` then turns into what the app reads.
TELLS = False
# The parts whose rail along the floor and the ceiling the watch draws anew when it is near, and the colour of that.
RAILED, RAIL_COLOUR = (), 0
# Parts that shine by themselves, and how brightly, whatever lamps are near.
SELF_LIT = {}
# What is seen from every side, by name: how wide a view of it is in pixels, how many squares one unit of its model is, its poses, how high above it the camera is, of how many directions `round` it there are views, how often it looks the same on the way round, its first view and how many there are up to its last, if it hasn't all, and its lamp: how high, how far to the front, and how wide. Or `pictures`, which gives them all, and after them those of its lamp. One with as many `views` as it is `round` is never mirrored, for whoever has something on one side only.
MODELS = {}
# The files of pictures that are ready as they are, by name, and which of them have soft edges. `BLADES` says how a flyer's `blades` are seen in each of its pictures, and `shade` is what it throws on the floor.
READY = {}
SOFT = ()
SHADE_REACH = 0.0
VIEWS_ROUND = 16
# The light on a thing or a monster, dim enough that a flash shows on it.
UNLIT = 0xB0B0B8
# The models of the monsters, items and barrels, by their letters on the map.
MODEL_OF = {}
# The pictures of a machine's lamp, calm and then angry.
EYES = ""


def BLADES():
    return []


def views(model):
    return model.get("views", model.get("round", VIEWS_ROUND) // model.get("fold", 1) // 2 + 1)


def tag(n):
    """What a level's files are named after."""
    return n


def painted(level, plane, x, y, p):
    """What a level has instead of the paving on a square of its "floor", its high "roof" or its "low" ceiling: a picture and whether it is as bright without a lamp, or None."""


def paving(kind, p, xx, yy, noise):
    """Three squares of a floor or ceiling, or None for the usual ones."""
