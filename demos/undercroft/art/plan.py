"""The floors, the kit's measurements, the slants and the light. Everything is in squares, one wall part wide."""
import math
from pathlib import Path

OUT = Path(__file__).resolve().parents[3] / "out" / "undercroft"

# North is up. S A N B L are walls, whose parts FLOORS names, and X stairs up, all solid.  . floor
# D door  G gate, which needs the key  P H K W J T U things that stand in the way but can be seen past
# F a grate with the listener standing in its light, and E the watcher: figures that are gone when the light comes back
# @ start  o oil  k key  n note  C candles  M a grate that lets the light in  l listener  w watcher
SLOTS = {"S": 0, "A": 1, "N": 2, "B": 3, "D": 4, "G": 5, "L": 5, "X": 6}
WALLS = "SANBLX"
ENEMIES = "lw"
OMENS = "FE"
GRATES = "MF"
ITEMS = "okn"
STANDING = "PHKWJTU"

# Each floor's own pictures. `wall` is how high it is, `parts` go by slot, `lantern` is the light's colour on its stone,
# `day` what comes down its stairs and `grate` what comes through its grates. `halved` are the slots whose parts are often
# seen from right beside them, so they get a sharper picture for that. Doors can't: drawing one
# in halves is a call too deep for the watch's stack.
FLOORS = [
    dict(name="ossuary", wall=1.3, parts=["stone", "arch", "niche", "skulls", "door", "loculus"], halved=[0, 1, 2, 3], stands={"P": "bonepillar", "H": "heap"},
         lantern=(330, 232, 138), day=(0.30, 0.50, 0.85), grate=(70, 110, 180)),
    dict(name="cellars", wall=1.3, parts=["plaster", "tun", "rack", "shelves", "cellardoor", "lattice"], halved=[0, 1, 2], stands={"K": "casks", "W": "well", "J": "hoist"},
         lantern=(322, 250, 172), day=(0.42, 0.55, 0.78), grate=(80, 115, 150)),
    dict(name="chapel", wall=1.7, parts=["ashlar", "window", "tracery", "walltomb", "oakdoor", "screen"], halved=[0, 1, 2], stands={"P": "pier", "T": "tomb", "U": "angel"},
         lantern=(292, 256, 206), day=(0.95, 0.78, 0.52), grate=(120, 60, 170)),
]

# `faces` is the start's heading: 0 north, 1 east, 2 south, 3 west. The notes go from south to north, west to east.
LEVELS = [
    dict(name="THE OSSUARY", faces=1, map="""
SSSNSSSSSSSSS
S...SBBBBBNSS
S.@.B.....oSS
S..nD..P.P.BS
S...B......BS
SSNSSBB.BBLSS
SLSSSSS.SSXSS
S.....F.SA.AS
N.BSSS..SS.SS
S.SoSS.SSB.BS
S.H..S.SB..CB
S...nD......S
SSSNSSSSSSSSS
""", notes=[["The stairs are", "the only way out.", "Mind your oil."], ["One of them is", "blind. It hears", "your boots.", "Light out, walk soft."]]),
    dict(name="THE CELLARS", faces=1, map="""
SSSAAASSNNNSS
SB....SS...SS
SA.K.K.D.J.NS
SS....oS..kNS
SSS.SSSSS.SSS
SN..D...D..SS
S..SB.W.A.SXS
S@nSS..CS.A.S
SSSSSS.SSGS.S
S...SM..N...S
SoK.D...B.J.S
S...S.l.S.n.S
SSNSSSASSSBSS
""", notes=[["The other one", "sees. It wants the", "flame. It can't", "find you in the dark."], ["It goes to where", "the noise was, not", "to where you are."]]),
    dict(name="THE CHAPEL", faces=0, map="""
SSASSNANSSASS
S...S.k.S...S
S.T.D.C.D.U.S
S.n.SBABS.o.S
SS.SS...SS.SS
SS.SAPwPASMSS
SN.D..M..D.NS
SS.SAP.PAS.SS
S..SSSDSSSl.S
S.......E...S
S..SBSGSBS..S
S@oSSS.SSSo.S
SSSSSSXSSSSSS
""", notes=[["Daylight, behind", "the bars. The key", "is where the", "candles burn."]]),
]

EYE = 0.62
# The camera stands this far behind the middle of its square, so that a wall ahead isn't in the player's face.
BACK = 0.35
# A step and a quarter turn each have this many poses.
PHASES = 10

STEP = 0.14
MOST = 10
SLANTS = [math.exp(k * STEP) for k in range(-MOST, MOST + 1)]
WIDE = 72
TALL = 104
# The watch rounds a row of a picture up to 64 bytes, which is 32 pixels.
SIZES = [(64, 88), (32, 32)]
# Plain stone is most of what is seen, so from close by it has a bigger picture.
FINE = (96, 128)
# A wall straight ahead is seen from close by and at one slant, so it can have a big picture.
PLATE = (160, 208)
# The slanted pictures of the stairs are for far away, where both ends of SLANTS are only a few pixels wide.
SLIM = 32

# The stairs are a real flight behind their wall, so a picture of them is right from one place only. The camera's places
# are few: these are the eye's distance to the wall on the way there, and then the poses of a turn in front of it, to
# the right and to the left, each from facing it to a quarter turn away.
APPROACH = [0.5 + BACK + i / PHASES for i in range(20)]
# Pixels of the screen to one of the picture: at rest right in front and one square off, on the way, and in a turn.
STAIR_GROW = dict(near=2.14, middle=1.6, walk=2.4, far=2.1, turn=4.0)
# From anywhere else they are slanted like other walls, as an eye this far in front of them sees them.
STAIRS_TURNED, STAIRS_AHEAD = 1.75, 3.3
CLIMB, CLIMB_SIZE = 16, 233
SCREEN = 466

GROUND_WIDE = 224
GROUND_TALL = 118
# Nobody looks at the ceiling for long, nor at the floor in a turn, so those pictures are smaller.
COARSE_WIDE = 128
COARSE_TALL = 68
# Rows of the view for which a picture of the floor goes past the screen's edge, for the bob of a step.
FOCAL = GROUND_WIDE / 2

REACH = 6.0

# Every picture that isn't a wall or a floor, and the one place that says how each is made. art/source/ has the
# pictures. To change the art, replace them, correct these tables and bake.
#
# A source picture is a square, FRAME squares of the crypt wide unless a table says otherwise. The thing stands in
# the middle, with its foot on the line FOOT squares up from the bottom. eyes.json says where eyes shine, as parts of
# the picture from its top left.
FRAME, FOOT = 1.7, 0.1
SOURCE = 320
CREATURE_SOURCE = 224

# <creature>-<act>-<phase>-<yaw>.png. Yaw 0 looks at the viewer, and each one after it turns the creature an eighth
# further to the viewer's right. The light is where the player holds the lantern: to the right of the viewer, low, and
# towards him, so a picture can't be mirrored.
LAMP = (1.5, -1.8, 0.2)
YAWS = 8
FRONT = (0, 1, 7)


def act(phases, yaws, pixels=78, cycles=0):
    """`yaws` says which phases each yaw gets. `cycles` is how many a creature walks through in a square."""
    return dict(phases=phases, cycles=cycles, pixels=pixels, shot=yaws)


# In a passage a creature is seen from straight ahead, behind or the side, so the yaws between get fewer pictures. Any
# other phase shows the nearest one's. A yaw with none shows the walk for a chase, and the nearest yaw for the rest.
ONCE = {yaw: (0,) for yaw in range(YAWS)}
LOOK_ROUND = {yaw: (1,) for yaw in range(YAWS)} | {yaw: (0, 1, 2) for yaw in (0, 2, 6)}


def gait(phases):
    return {yaw: range(0, phases, 1 if yaw in (0, 2, 6) else 2) for yaw in range(YAWS)}


def charge(phases):
    return {0: range(phases), 1: range(0, phases, 2), 7: range(0, phases, 2)}


# The acts, in the order the app counts them. The app draws the light in `eyes`, where eyes.json has them.
# `model` works in metres, and `metre` is one in squares of the crypt.
CREATURES = {
    "listener": dict(light=LAMP, model="stalker.py", metre=0.55, acts=dict(
        stand=act(1, ONCE), walk=act(8, gait(8), cycles=2), chase=act(6, charge(6), cycles=1),
        search=act(3, LOOK_ROUND), glare=act(1, ONCE), stare=act(2, {0: (0, 1)}), lunge=act(5, {0: range(5)}, pixels=80))),
    "watcher": dict(light=LAMP, eyes=True, model="watcher.py", metre=0.55, acts=dict(
        stand=act(1, ONCE), walk=act(6, gait(6), cycles=1), chase=act(4, charge(4), cycles=1),
        search=act(3, LOOK_ROUND), glare=act(1, ONCE), stare=act(2, {0: (0, 1)}), lunge=act(5, {0: range(5)}, pixels=80))),
}
# From the side and behind, a creature is not what the player looks at, or not for long.
PIXELS_BEHIND = 62
# Pictures of a creature share strips, at most this wide.
STRIP = 512
NEARS = 4
# The poses, all seen from the front, whose outlines are shadows.
SHADES = [("stand", 0), ("walk", 0), ("walk", 4), ("chase", 0), ("lunge", 2), ("lunge", 4)]
# The view of a creature that has the player: a square, black round it.
NEAR = 228
# How many pixels tall the outline of a standing creature is as a shadow, and how dark.
SHADOW_TALL, SHADOW = 40, 0.62
# What stands about on one floor, in the middle of its square: a picture from each of `yaws` sides, or fewer where
# `folds` sides are alike. Photographed from STAND_FROM squares off, in a frame STAND_FRAME squares wide.
STANDS = {
    "bonepillar": dict(pixels=105, yaws=1),
    "heap": dict(pixels=110, yaws=1),
    "casks": dict(pixels=100, yaws=4),
    "well": dict(pixels=100, yaws=4, folds=2),
    "hoist": dict(pixels=95, yaws=2, folds=2),
    "pier": dict(pixels=95, yaws=1),
    "tomb": dict(pixels=100, yaws=4, folds=2),
    "angel": dict(pixels=90, yaws=4),
}
STAND_FROM, STAND_FRAME, STAND_SIZE = 2.2, 2.2, 660
THINGS = {
    "oil": dict(pixels=160, frame=0.75, light=LAMP),
    "key": dict(pixels=170, frame=0.75, light=LAMP),
    "note": dict(pixels=150, frame=0.75, light=LAMP),
    "candles": dict(pixels=120, frame=0.75, light=LAMP),
    "lantern_lit": dict(pixels=150, frame=1.4, light=(-1.2, -2, 0.6)),
    "lantern_unlit": dict(pixels=150, frame=1.4, light=(-1.2, -2, 0.6)),
}


def frames(creature):
    """Every picture of a creature, as act, phase and yaw."""
    return [(name, phase, yaw) for name, how in CREATURES[creature]["acts"].items() for yaw, phases in how["shot"].items() for phase in phases]


def pixels(creature, name, yaw):
    """How many a square gets on the watch."""
    return CREATURES[creature]["acts"][name]["pixels"] if yaw in FRONT else PIXELS_BEHIND


def lantern(d):
    """How bright the lantern is at a distance, from 0 to 1."""
    return 1 / (1 + (d / 1.9) ** 2) * min(1, max(0, (REACH - d) / 2))


def turned(i):
    """Where the eye is at pose i of a turn to the right in front of the stairs, as squares aside and behind the wall, and its heading."""
    a = i / PHASES * math.pi / 2
    return -BACK * math.sin(a), -0.5 - BACK * math.cos(a), a


def stair_views():
    """Every place the stairs have an exact picture from: aside, ahead of the wall's middle, heading, and the picture's scale."""
    how = lambda i: "near" if i == 0 else "middle" if i == PHASES else "walk" if i < PHASES else "far"
    out = [(0.0, -d, 0.0, STAIR_GROW[how(i)]) for i, d in enumerate(APPROACH)]
    out += [(*turned(i), STAIR_GROW["turn"]) for i in range(1, PHASES + 1)]
    return out + [(-x, y, -a, grow) for x, y, a, grow in out[len(APPROACH):]]


def stair_box(view, wall):
    """The part of the screen that the stairs' wall covers: its corners, clipped, and the box round them."""
    x, y, a, _ = view
    middle = SCREEN / 2
    ends = []
    for corner in (-0.5, 0.5):
        aside, ahead = (corner - x) * math.cos(a) + y * math.sin(a), (corner - x) * math.sin(a) - y * math.cos(a)
        ends.append((aside, ahead))
    (x0, z0), (x1, z1) = ends
    def cut(p, q, side):
        """Moves p along the wall to the edge of the view if it is outside."""
        fp, fq = p[1] + side * p[0], q[1] + side * q[0]
        if fp >= 0.0:
            return p
        t = fp / (fp - fq)
        return p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t
    left, right = cut((x0, z0), (x1, z1), 1), cut((x1, z1), (x0, z0), -1)
    shape = [(middle + middle * px / pz, middle - middle * h / pz) for px, pz, h in ((*left, wall - EYE), (*right, wall - EYE), (*right, -EYE), (*left, -EYE))]
    xs, ys = [p[0] for p in shape], [min(SCREEN, max(0, p[1])) for p in shape]
    return shape, (min(xs), min(ys), max(xs), max(ys))


def rows(level):
    """The map from south to north, so that rows[y][x] is the square at x, y."""
    return level["map"].split()[::-1]
