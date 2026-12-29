// Written by art/bake.py.
import Toybox.Lang;

const EYE = 0.64;
const WALL = 1.5;
const TALLNESS = [1.5, 1.5, 1.5, 1.5, 1.5, 2.0, 2.0, 3.5, 2.0, 3.5, 1.5, 2.0, 3.5, 1.5, 1.5, 3.5, 1.5, 1.5, 2.0] as Array<Float>;
const SHEET_WIDE = [72, 48, 24] as Array<Number>;
const MIDDLE_WIDE = 48;
const SMALL_WIDE = 24;
const SHEET_TALL = [[120, 120, 120, 120, 120, 120, 120, 120, 120, 120, 120, 120, 120, 120, 120, 120, 120, 120, 120], [80, 80, 80, 80, 80, 80, 80, 80, 80, 80, 80, 80, 80, 80, 80, 80, 80, 80, 80], [40, 40, 40, 40, 40, 40, 40, 40, 40, 40, 40, 40, 40, 40, 40, 40, 40, 40, 40]] as Array<Array<Number> >;
const LIT_WIDE = 64;
const LIT_TALL = [64, 64, 64, 64, 64, 64, 64, 64, 64, 64, 64, 64, 64, 64, 64, 64, 64, 64, 64] as Array<Number>;
const LIT_EVERY = 2;
const LIT_GAIN = 2.0;
const RAIL_PART = -1;
const DOOR_PART = 4;
// The side of a train's closed wagon, its end and its back.
const WAGON_PART = 0;
const WAGON_END_PART = 0;
const WAGON_BACK_PART = 0;
// The parts that have a straight rail along the floor and the ceiling, and its colour.
const RAILED = [] as Array<Number>;
const RAIL_COLOUR = 0;
// The parts that can be seen through, for depth.ts.
const OPEN_PARTS = [] as Array<Number>;
const CRACK_PART = -1;
const STEP = 0.14;
const MOST = 10;
const LEVEL_WIDE = 26;
const LEVEL_HIGH = 15;
const RAISED = 1.0;
const FLOOR_EDGES = [7.5, 5.3731, 4.4454, 3.8071, 3.3171, 2.9217, 2.593, 2.3143, 2.0746, 1.8663, 1.6837, 1.5226, 1.3797, 1.2524, 1.1385, 1.0363, 0.9444, 0.8614, 0.7864, 0.7182, 0.64] as Array<Float>;
const YARD_EDGES = [11.0, 7.7647, 5.481, 4.4702, 3.7966, 3.2866, 2.8786, 2.5418, 2.2578, 2.0147, 1.8045, 1.621, 1.4598, 1.3173, 1.1909, 1.0783, 0.9775, 0.8873, 0.8061, 0.7328, 0.6662, 0.6056, 0.5506, 0.5005, 0.47] as Array<Float>;
const CEILING_EDGES = [7.5, 4.7368, 3.7494, 3.085, 2.5884, 2.1985, 1.8832, 1.6232, 1.4058, 1.2221, 1.0656, 0.9315, 0.86] as Array<Float>;
const TIP_FLOOR_EDGES = [10.5, 6.8108, 4.6654, 3.7604, 3.1327, 2.6558, 2.277, 1.9676, 1.7102, 1.4933, 1.3085, 1.15, 1.0131, 0.8943, 0.7907, 0.6998, 0.6193, 0.548, 0.485, 0.4292, 0.3798, 0.33] as Array<Float>;
const TIP_CEILING_EDGES = [7.5, 4.6154, 3.6209, 2.9549, 2.4599, 2.0734, 1.7628, 1.5082, 1.2965, 1.1188, 0.9684, 0.8403, 0.7306, 0.6353, 0.58] as Array<Float>;
const STEEPEST_TIP = 0.466;
const CELLAR_EDGES = [8.5, 4.7442, 3.4935, 2.7312, 2.1919, 1.7864, 1.4708, 1.2199, 1.0172, 0.8517, 0.7155, 0.6012, 0.5052, 0.47] as Array<Float>;
const HIGH_EDGES = [11.0, 6.7692, 4.4494, 3.5173, 2.8801, 2.4024, 2.0277, 1.7256, 1.4774, 1.2708, 1.0971, 0.95, 0.86] as Array<Float>;
const ROOF_EDGES = [8.5, 4.6364, 3.3894, 2.6305, 2.0961, 1.6962, 1.3868, 1.1421, 0.9457, 0.86] as Array<Float>;
const HALL_EDGES = [13.0, 7.8, 5.4832, 4.0221, 3.0156, 2.2914, 1.7566, 1.3513, 1.0394, 0.7996, 0.6151, 0.47] as Array<Float>;
const LOW_EDGES = [13.0, 5.4832, 3.0156, 2.2174, 1.6304, 1.1988, 0.8815, 0.6482, 0.47] as Array<Float>;
const GALLERY_EDGES = [13.0, 7.8, 5.4832, 4.0221, 3.0156, 2.2914, 1.7566, 1.3513, 1.0394, 0.7996, 0.6151, 0.47] as Array<Float>;
const UNDER_EDGES = [13.0, 8.7313, 6.557, 5.103, 4.0487, 3.2517, 2.6336, 2.1461, 1.7567, 1.4399, 1.1803, 0.9674, 0.86] as Array<Float>;
const FALL = 0.62;
const STEPS = 6;
const TREAD_WIDE = 192;
// How bright the picture is on the whole.
const TREAD_LIGHT = 0.46;
const TREAD_TALL = 32;
const RISER_WIDE = 192;
const RISER_TALL = 20;
const SKY_WIDE = 1024;
const SKY_TALL = 114;
// Of its top row, for above it.
const SKY_TOP = 0x000000;
const FOGS = 8;
const SECTORS = 16;
const SPRITE_WIDE = [64, 64, 58, 58, 58, 88, 88, 36, 36, 24, 48, 110, 48, 128, 128, 64, 64, 64, 64, 96, 96, 96, 96, 96, 32, 72, 72, 72, 64] as Array<Number>;
const SPRITE_TALL = [55, 55, 69, 69, 69, 75, 75, 32, 31, 36, 72, 220, 56, 186, 186, 73, 73, 27, 27, 96, 96, 96, 96, 96, 33, 126, 126, 126, 72] as Array<Number>;

enum { SPRITE_DRONE0, SPRITE_DRONE1, SPRITE_BRUTE0, SPRITE_BRUTE1, SPRITE_BRUTE2, SPRITE_WARDEN0, SPRITE_WARDEN1, SPRITE_HEALTH, SPRITE_AMMO, SPRITE_KEY, SPRITE_BARREL, SPRITE_GUN, SPRITE_ROCKETS, SPRITE_LAUNCHER0, SPRITE_LAUNCHER1, SPRITE_ROCKET0, SPRITE_ROCKET1, SPRITE_TURNED0, SPRITE_TURNED1, SPRITE_BOOM0, SPRITE_BOOM1, SPRITE_BOOM2, SPRITE_BOOM3, SPRITE_BOOM4, SPRITE_PUFF, SPRITE_BRAZIER0, SPRITE_BRAZIER1, SPRITE_BRAZIER2, SPRITE_LAMP }

// Of each thing that is seen from every side: how many squares a pixel is, its directions in a radian and in each part of a turn that looks alike, its views, its first view, where the pictures of its lamp start or -1, how far its lowest point is below its middle, and its lamp if that has none: how high, how far to the front and how wide.
const MODELS = [] as Array<Array<Float> >;
// For each of MODELS, the one that a level without its own pictures draws it with, or -1.
const MODEL_SMALLER = [] as Array<Number>;
// For each of the flyer's pictures: where the hub of its blades is, then where their right and their front point, to the right and up in squares.
const BLADES = [] as Array<Float>;
const BLADES_SPRITE = -1;
const STEAM_SPRITE = -1;
const SHADE_SPRITE = -1;
// How many squares the shade reaches from its middle.
const SHADE_REACH = 0.0;
const SOFT_SPRITES = [] as Array<Number>;
// The models of the kinds of monster, item and barrel, or -1.
const MONSTER_MODELS = [-1, -1, -1] as Array<Number>;
const ITEM_MODELS = [-1, -1, -1, -1] as Array<Number>;
const BARREL_MODEL = -1;
const UNLIT = 0xB0B0B8;
const EYE_SPRITE = -1;
const EYE_PIXELS = 1;

// By size, then part, then slant. A slight part has no large ones.
(:extendedCode)
function sheets() as Array<ResourceId?> {
    var all = sheets0();
    return all;
}

(:extendedCode)
function sheets0() as Array<ResourceId?> {
    return [
    Rez.Drawables.tile_00, Rez.Drawables.tile_01, Rez.Drawables.tile_02,
    Rez.Drawables.pipes_00, Rez.Drawables.pipes_01, Rez.Drawables.pipes_02,
    Rez.Drawables.vat_00, Rez.Drawables.vat_01, Rez.Drawables.vat_02,
    Rez.Drawables.gauges_00, Rez.Drawables.gauges_01, Rez.Drawables.gauges_02,
    Rez.Drawables.door_00, Rez.Drawables.door_01, Rez.Drawables.door_02,
    null, null, null,
    null, null, null,
    null, null, null,
    null, null, null,
    null, null, null,
    Rez.Drawables.slab_00, Rez.Drawables.slab_01, Rez.Drawables.slab_02,
    null, null, null,
    null, null, null,
    null, null, null,
    null, null, null,
    null, null, null,
    null, null, null,
    null, null, null,
    null, null, null,
    Rez.Drawables.tile_10, Rez.Drawables.tile_11, Rez.Drawables.tile_12,
    Rez.Drawables.pipes_10, Rez.Drawables.pipes_11, Rez.Drawables.pipes_12,
    Rez.Drawables.vat_10, Rez.Drawables.vat_11, Rez.Drawables.vat_12,
    Rez.Drawables.gauges_10, Rez.Drawables.gauges_11, Rez.Drawables.gauges_12,
    Rez.Drawables.door_10, Rez.Drawables.door_11, Rez.Drawables.door_12,
    Rez.Drawables.upper_10, Rez.Drawables.upper_11, Rez.Drawables.upper_12,
    Rez.Drawables.uppers_10, Rez.Drawables.uppers_11, Rez.Drawables.uppers_12,
    Rez.Drawables.halltile_10, Rez.Drawables.halltile_11, Rez.Drawables.halltile_12,
    Rez.Drawables.vatup_10, Rez.Drawables.vatup_11, Rez.Drawables.vatup_12,
    Rez.Drawables.hallvat_10, Rez.Drawables.hallvat_11, Rez.Drawables.hallvat_12,
    Rez.Drawables.slab_10, Rez.Drawables.slab_11, Rez.Drawables.slab_12,
    Rez.Drawables.slabup_10, Rez.Drawables.slabup_11, Rez.Drawables.slabup_12,
    Rez.Drawables.hallslab_10, Rez.Drawables.hallslab_11, Rez.Drawables.hallslab_12,
    Rez.Drawables.porthole_10, Rez.Drawables.porthole_11, Rez.Drawables.porthole_12,
    Rez.Drawables.window_10, Rez.Drawables.window_11, Rez.Drawables.window_12,
    Rez.Drawables.hallpipes_10, Rez.Drawables.hallpipes_11, Rez.Drawables.hallpipes_12,
    Rez.Drawables.tiles_10, Rez.Drawables.tiles_11, Rez.Drawables.tiles_12,
    Rez.Drawables.slabs_10, Rez.Drawables.slabs_11, Rez.Drawables.slabs_12,
    Rez.Drawables.slabups_10, Rez.Drawables.slabups_11, Rez.Drawables.slabups_12,
    Rez.Drawables.tile_20, Rez.Drawables.tile_21, Rez.Drawables.tile_22,
    Rez.Drawables.pipes_20, Rez.Drawables.pipes_21, Rez.Drawables.pipes_22,
    Rez.Drawables.vat_20, Rez.Drawables.vat_21, Rez.Drawables.vat_22,
    Rez.Drawables.gauges_20, Rez.Drawables.gauges_21, Rez.Drawables.gauges_22,
    Rez.Drawables.door_20, Rez.Drawables.door_21, Rez.Drawables.door_22,
    Rez.Drawables.upper_20, Rez.Drawables.upper_21, Rez.Drawables.upper_22,
    Rez.Drawables.uppers_20, Rez.Drawables.uppers_21, Rez.Drawables.uppers_22,
    Rez.Drawables.halltile_20, Rez.Drawables.halltile_21, Rez.Drawables.halltile_22,
    Rez.Drawables.vatup_20, Rez.Drawables.vatup_21, Rez.Drawables.vatup_22,
    Rez.Drawables.hallvat_20, Rez.Drawables.hallvat_21, Rez.Drawables.hallvat_22,
    Rez.Drawables.slab_20, Rez.Drawables.slab_21, Rez.Drawables.slab_22,
    Rez.Drawables.slabup_20, Rez.Drawables.slabup_21, Rez.Drawables.slabup_22,
    Rez.Drawables.hallslab_20, Rez.Drawables.hallslab_21, Rez.Drawables.hallslab_22,
    Rez.Drawables.porthole_20, Rez.Drawables.porthole_21, Rez.Drawables.porthole_22,
    Rez.Drawables.window_20, Rez.Drawables.window_21, Rez.Drawables.window_22,
    Rez.Drawables.hallpipes_20, Rez.Drawables.hallpipes_21, Rez.Drawables.hallpipes_22,
    Rez.Drawables.tiles_20, Rez.Drawables.tiles_21, Rez.Drawables.tiles_22,
    Rez.Drawables.slabs_20, Rez.Drawables.slabs_21, Rez.Drawables.slabs_22,
    Rez.Drawables.slabups_20, Rez.Drawables.slabups_21, Rez.Drawables.slabups_22
    ] as Array<ResourceId?>;
}

// For each part, what light from the left catches at every other slant, above the same for the right.
(:extendedCode)
function litSheets() as Array<ResourceId?> {
    return [Rez.Drawables.tile_lit, Rez.Drawables.pipes_lit, Rez.Drawables.vat_lit, Rez.Drawables.gauges_lit, Rez.Drawables.door_lit, null, null, null, null, null, Rez.Drawables.slab_lit, null, null, null, null, null, null, null, null] as Array<ResourceId?>;
}

(:extendedCode)
function sprites() as Array<ResourceId> {
    return [Rez.Drawables.drone0, Rez.Drawables.drone1, Rez.Drawables.brute0, Rez.Drawables.brute1, Rez.Drawables.brute2, Rez.Drawables.warden0, Rez.Drawables.warden1, Rez.Drawables.health, Rez.Drawables.ammo, Rez.Drawables.key, Rez.Drawables.barrel, Rez.Drawables.gun, Rez.Drawables.rockets, Rez.Drawables.launcher0, Rez.Drawables.launcher1, Rez.Drawables.rocket0, Rez.Drawables.rocket1, Rez.Drawables.turned0, Rez.Drawables.turned1, Rez.Drawables.boom0, Rez.Drawables.boom1, Rez.Drawables.boom2, Rez.Drawables.boom3, Rez.Drawables.boom4, Rez.Drawables.puff, Rez.Drawables.brazier0, Rez.Drawables.brazier1, Rez.Drawables.brazier2, Rez.Drawables.lamp] as Array<ResourceId>;
}

(:extendedCode)
function modelSheets() as Array<ResourceId> {
    return [] as Array<ResourceId>;
}

// Each level's floor and ceiling, then its raised floor and the ceiling over that.
(:extendedCode)
function grounds() as Array<Array<ResourceId> > {
    return [[Rez.Drawables.floor0, Rez.Drawables.ceiling0, Rez.Drawables.roof0], [Rez.Drawables.floor1, Rez.Drawables.ceiling1]] as Array<Array<ResourceId> >;
}

(:extendedCode)
function levelNames() as Array<String> {
    return ["THE SLUICE", "LOW ROOMS"] as Array<String>;
}

(:extendedCode)
function levels() as Array<ResourceId> {
    return [Rez.JsonData.Level0, Rez.JsonData.Level1] as Array<ResourceId>;
}

// For each of MODELS its pictures, pose by pose and then its lamp's: where each is in the sheet, how wide and tall it is, and where in the sheet the thing's own middle is.
(:extendedCode)
function modelCells() as Array<ResourceId> {
    return [] as Array<ResourceId>;
}

// Each level's books in pieces, as loading one takes twice its size.
(:extendedCode)
function shelves() as Array<Array<ResourceId> > {
    return [[Rez.JsonData.Books00, Rez.JsonData.Books01, Rez.JsonData.Books02, Rez.JsonData.Books03, Rez.JsonData.Books04, Rez.JsonData.Books05, Rez.JsonData.Books06, Rez.JsonData.Books07], [Rez.JsonData.Books10, Rez.JsonData.Books11, Rez.JsonData.Books12, Rez.JsonData.Books13, Rez.JsonData.Books14, Rez.JsonData.Books15, Rez.JsonData.Books16, Rez.JsonData.Books17]] as Array<Array<ResourceId> >;
}
