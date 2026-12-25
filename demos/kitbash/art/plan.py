"""The levels, the kit's measurements and the slants. Everything is in squares, one wall part wide."""
import math
from pathlib import Path

OUT = Path(__file__).resolve().parents[3] / "out" / "kitbash"

# North is up. A capital that names a part is a solid square with that part on its sides.
# . floor  ~ goo, or water in the cellar  X way out  D door  R red door  c crate  @ start
# d drone  b brute  w warden  h health  a ammo  k red key  r rockets
# L door the trap opens  K cracked wall  o barrel  C container  W wall of the yard  F wall of the building beyond it  Q two containers on each other
# A cellar wall  E one with an arch  f brazier
PARTS = {"P": "panel", "S": "ribs", "M": "monitor", "V": "vent", "B": "brick", "T": "tank", "N": "rune", "c": "crate", "D": "door", "R": "door", "L": "door", "W": "bulwark", "F": "panel", "Q": "container", "K": "crack", "A": "vault", "E": "arch"}
# Parts that a difference of heights puts up, and not a letter.
CELLAR = ["vault", "arch", "ashlar", "footing", "flight", "rail", "vaults", "ashlars"]
# Of a hall two storeys high: the wall over the lower one, the same with a window, the gallery's railing and the side of the steps up to it.
HALL = ["nave", "lancet", "balusters", "flank", "naves", "runes", "railing", "cliff", "casement"]
NAMES = [p for p in dict.fromkeys(PARTS.values()) if p not in CELLAR] + ["ledge", "girder", "lintel"] + CELLAR + HALL
# Thin or high up, so they do without the largest pictures and the light ones. A level can name others as `coarse`, to save memory.
SLIGHT = ("girder", "lintel", "vaults", "ashlars", "flank", "naves", "runes", "railing", "cliff", "casement")
# Some squares of one part in one picture, for where they are too far off to need one each.
PAIRS = {"vault": ("vaults", 2), "ashlar": ("ashlars", 2), "nave": ("naves", 3), "rune": ("runes", 3), "balusters": ("railing", 3)}
# In a hall also what is below and over the gallery's height, by the second.
CLIFFS = {"nave": ("cliff", 3), "lancet": ("casement", 1)}
# Three squares long, which is too coarse for the smallest pictures.
LONG = ("flank", "naves", "runes", "railing", "cliff")
# The app draws these itself, without pictures.
DRAWN = ("rail",)
# With holes in them, so they hide nothing. A flight's side has the shape of its steps, which hide what they do by themselves.
OPEN = ("girder", "rail", "flight", "balusters", "railing", "flank")
# `zones` says how high each square is. A space is a room, and _ the open yard, both at 0. ^ is open and U a room, both at RAISED. n is a ramp that rises to the north, or a flight of steps in a level with a `roof`.
# A level with a `storey` has a second floor that high over some of the first. There a space is a square with a low ceiling and nothing over it, g one with the gallery over it, o one that is open to the top of the hall, and n the steps. `above` is the map of what is on the gallery. `windows` are the squares of wall with one over the gallery's height, `chains` the lamps that hang from the dark, and `beam` the light that falls from a window to a place on the floor.
# A `roof` is one ceiling so high over all of it, and `lantern` the colour of the light that the player carries, which is then the only one but for the braziers.
LEVELS = [
    dict(name="INTAKE", dim=(0.30, 0.32, 0.40), plates=(0.95, 0.93, 0.90), map="""
PPPVPPPPPPMMMMPPPP
P....PP.........PP
P.@..D....S..S..dP
P....PP.r........P
PVPPPPP..c.......P
MahPPPPPPP..PPPVPP
M..PPPPPPP..PPPPPP
M.......D.r....PPP
M.b.c.PPPP..b..RXP
MSS...PPPP.....PPP
P....PPPPP..c..aPP
P.k..PPPPP......dP
P.r..PPPPP~~~..h.P
PPPVPPPPPPPPPPMMPP
""", lamps=[(2, 11, "white"), (8, 11, "white"), (12, 10, "white"), (15, 11, "white"), (10, 7, "red"), (4, 6, "red"), (2, 2, "white"), (12, 5, "white"), (13, 2, "white"), (16, 5, "green"), (1, 7, "white")]),
    dict(name="THE YARD", dim=(0.26, 0.28, 0.36), night=(0.34, 0.37, 0.55), plates=(0.92, 0.93, 0.97), trap=(13, 8, 16, 10), coarse=("monitor", "crack"), pixels=32, map="""
WWWWWWWWWWWWPPMMPP
W..r..d...==R.P..P
W.........~~Fa...M
W.........~~F....M
W....QQ...~~F....M
W....QQb..~~F....P
W.d.......~~FPLPPP
W......QQo~~F....P
W..C...QQo~~Fob.oP
W..o....k.~~F..b.P
PPPPPDPPPKPPP....P
P...P..aK.hPP....P
P@..D..dP.rPPhX..P
PPPPPPPPPPPPPPPPPP
""", zones="""
                  
 ^^^^^^^^^^^UU UU 
 ^^_________ UUUU 
 n__________ UUUU 
 n__________ UUUU 
 n__________ UUUU 
 ___________  U   
 ___________ UUUU 
 __^________ UUUU 
 ___________ UUUU 
             UUUU 
             UUUU 
             UUUU 
                  
""", lamps=[(2, 2, "white"), (6, 1, "white"), (10, 1, "red"), (5, 5, "white"), (3, 8, "white"), (8, 9, "white"), (1, 11, "red"), (7, 12, "white"), (14, 11, "white"), (15, 9, "white"), (14, 7, "red"), (14, 4, "red"), (15, 1, "white"), (13, 2, "white")]),
    dict(name="GOO WORKS", dim=(0.24, 0.31, 0.27), plates=(0.86, 0.95, 0.84), map="""
BBBBBTTTBBBBBVBBBB
B@..BB.r......BB.B
B...D..~~~~~~..D.B
BBBBB..~~dd~~..B.B
BTTTB..~~~~~~..B.B
Bh.aB........b.B.B
B......BBBBBB..B.B
B.b..BTTBBBBBRBB.B
B...BBB....r..BBkB
BBDBBBB.S..S.dBBBB
B....BB........XXB
Ba.d.BB..c.b...XXB
B.hh.VB.r......TTB
BBBBBBBTTTTTBBBBBB
""", lamps=[(2, 11, "white"), (6, 12, "white"), (13, 11, "white"), (6, 8, "white"), (13, 8, "white"), (2, 6, "green"), (16, 10, "red"), (16, 6, "red"), (2, 2, "white"), (9, 4, "white"), (12, 2, "white"), (15, 3, "green")]),
    dict(name="THE CELLAR", dim=(0.5, 0.5, 0.5), plates=(1.0, 0.97, 0.92), roof=2.5, lantern=(255, 216, 164), facing=180, map="""
AAAAAAAAAAAAAAAAAA
A.@AAAAAAAAAAAAAAA
A.....fEAAAAAAAAAA
A......AAAAAAAAAAA
A......AAAAAAAAAAA
A......AAAAEAAAAAA
A...A..AAAA.b.dXAA
E.......dAA.~~~~AA
A..h....aAA.~~~~EA
Af.....A.EA.~f~~AA
AAAEAAAA..Aa~~~~AA
AAAAAAAfd...~~~~AA
AAAAAAAAAAAAAAEAAA
AAAAAAAAAAAAAAAAAA
""", zones="""
                  
 ^^               
 nn____           
 nn____           
 nn____           
 ______           
 ___ __    _____  
 ________  _____  
 ________  _____  
 ______ _  _____  
        __ _____  
       _________  
                  
                  
""", lamps=[]),
    dict(name="THE CORE", dim=(0.36, 0.23, 0.24), plates=(0.98, 0.84, 0.80), map="""
NNNNNNNNNNNNNNNNNN
N@.N..a....b..N.hN
Na.N..NNNNNN..D..N
N..D..Na.haN..N.aN
NNNN..N.dd.N..NbbN
NBBN..NNDNNN..NNNN
Nr....b..........N
N.c..h.......c.a.N
NNMMNNRNNNNMMNNN.N
NNNNa.......hNNN.N
N.~~..S.r.S..~NNkN
N.~~.....w...~rNNN
Nah.rS...XS...hNNN
NNNNNNNNNNNNNNNNNN
""", lamps=[(1, 11, "white"), (5, 11, "white"), (12, 11, "red"), (16, 11, "white"), (9, 10, "red"), (3, 7, "white"), (8, 6, "red"), (14, 6, "white"), (16, 4, "red"), (6, 4, "red"), (9, 2, "red"), (12, 2, "white"), (2, 1, "white")]),
    dict(name="THE HALL", dim=(0.30, 0.20, 0.21), plates=(0.95, 0.84, 0.80), storey=1.5, facing=0, map="""
NNNNNNNNNNNNNNNNNN
NNNNNNNNNNNNNNNNNN
NNN.a.........hNNN
NNN.........b..NNN
NNN............NNN
NNN............NNN
NNN.....w......NNN
NNN............NNN
NNN............NNN
NNN............NNN
NNN...........rNNN
NNNNNN.@.NNNNNNNNN
NNNNNN...NNNNNNNNN
NNNNNNNNNNNNNNNNNN
""", zones="""
                  
                  
   gggggggggggg   
   gggggggggggg   
   gggggggggggg   
   nnoooooooogg   
   nnoooooooogg   
   nnoooooooogg   
   oooooooooogg   
   oooooooooogg   
   oooooooooogg   
                  
                  
                  
""", above="""
                  
                  
   ............   
   .....d......   
   ............   
             ..   
             ..   
             d.   
             ..   
             ..   
             hX   
                  
                  
                  
""", windows=[(x, 12) for x in range(6, 12)], chains=[(5.5, 4.5, 2.55), (11.0, 7.0, 2.55)], beam=(9.0, 12.0, 3.4, 8.5, 4.9),
         lamps=[(4, 11, "red"), (9, 11, "red"), (14, 9, "red"), (14, 5, "red"), (7, 1, "white")]),
]
WALLS = "PSMVBTNWFQAE"
MONSTERS = "dbw"
ITEMS = "hakr"

EYE = 0.64
WALL = 1.5
# A crate is as tall as the eye, so its top never shows.
HEIGHTS = {"crate": EYE, "bulwark": 2.25, "ledge": 1.0, "girder": 1.0, "container": 1.0, "lintel": 0.75, "vault": 2.5, "vaults": 2.5, "arch": 2.5, "footing": 1.0, "flight": 1.0, "rail": 1.45, "nave": 2.5, "naves": 2.5, "lancet": 2.5, "balusters": EYE, "railing": EYE, "flank": 1.5, "cliff": 4.0, "casement": 4.0}
# How much higher a raised square is, and how far up the wall behind the yard goes.
RAISED = 1.0
# A flight's steps, and the pictures that they are laid with, by their width and height.
STEPS = 6
TREAD, RISER = (96, 32), (96, 20)
# The lantern's light falls by this power of the distance. Between a wall's ends it then falls by how many times farther one is, which its slant says, so the pictures hold it.
FALL = 0.62
OUTSIDE = HEIGHTS["bulwark"]

STEP = 0.14
MOST = 10
SLANTS = [math.exp(k * STEP) for k in range(-MOST, MOST + 1)]
# The renders are made this size, and each is kept in three. A draw costs more from a picture over 4,096 pixels.
WIDE = 72
TALL = 120
SIZES = [(72, 120), (48, 80), (24, 40)]
# How many more rows the largest picture of a very tall part has.
DETAIL = {"vault": 4 / 3, "arch": 4 / 3}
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
