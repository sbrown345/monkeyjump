// Written by art/bake.py.
import Toybox.Lang;

const NODES = 592;
const NODE_STEP = 4.0063;
const ROAD_HALF = 5.0;
const RIBBON_HALF = 8.0;
const WORLD_WIDE = 640.0;
const WORLD_HIGH = 512.0;
const MAP_PIXELS = 0.8;
const PAR_MS = 72952;
const SKY_WIDE = 848;
const SKY_TALL = 212;
const SKY = 5848937;
const FAR_LAND = 1641000;
const VALLEY_TALL = 96;
const SKY_BELOW = 14;
const BEAM_HALF = 176;
const BEAM_TOP = 20;
const SLANT_STEP = 0.2;
const FAMILY_WIDE = [96, 96, 64, 64] as Array<Number>;
const FAMILY_TALL = [72, 72, 24, 48] as Array<Number>;
// The table of slants, as art/slants.py says.
const FINE_P = 50.0;
const FROM_P = 0.1;
const MANY_P = 46;
const FIRST_FINE_P = 80.0;
const FIRST_FROM_P = 0.04;
const FIRST_MANY_P = 78;
const FIRST_CUT = 1.8;
const SIDE_CUT = 1.2;
const LEAST_CUT = 0.6;
const GAP_CUT = 2.4;
const FINE_Q = 32.0;
const FROM_Q = 0.5;
const MANY_Q = 52;
const WALL_KINDS = 7;
const RAIL_WALL = 2;
const STONES_WALL = 1;
const FIRST_GATE = 5;
const GATE_HALF = [8.0, 16.0] as Array<Float>;
// Metres.
const WALL_HIGH = [11.0, 1.0, 1.0, 5.3, 10.0, 7.0, 14.0] as Array<Float>;
// By size, then kind.
const WALL_WIDE = [96, 96, 96, 96, 96, 160, 192, 48, 48, 48, 48, 48, 64, 80] as Array<Number>;
const WALL_TALL = [80, 16, 16, 64, 80, 56, 80, 40, 8, 8, 32, 40, 28, 40] as Array<Number>;
const WALL_SLANTS = [7, 7, 7, 7, 4, 1, 1, 3, 3, 3, 3, 2, 1, 1] as Array<Number>;
const CAR_SHEET = 6;
// Metres from the camera where the cars' pictures change from close to middling, and from those to far.
const CAR_SWAP_NEAR = 7.8;
const CAR_SWAP_FAR = 17.4;
const PLAYER_VIEWS_COVER_RADIANS = 0.569;
// The tints that paint the grey car: the player's, then the rivals'.
const PAINTS = [16739880, 3966719, 15788772, 16760360] as Array<Number>;
const ARROW_VIEWS = 2;
const ARROW_LEFT_VIEWS = 3;

function lightSheets() as Array<ResourceId> {
    return [Rez.Drawables.treeline, Rez.Drawables.beam, Rez.Drawables.tail, Rez.Drawables.tail_brake, Rez.Drawables.brake, Rez.Drawables.sweep, Rez.Drawables.sheen] as Array<ResourceId>;
}

function carSheets() as Array<ResourceId> {
    return [Rez.Drawables.car_0_0, Rez.Drawables.car_0_1, Rez.Drawables.car_0_2, Rez.Drawables.car_0_3, Rez.Drawables.car_0_4, Rez.Drawables.car_1_0, Rez.Drawables.car_1_1, Rez.Drawables.car_1_2, Rez.Drawables.car_1_3, Rez.Drawables.car_1_4, Rez.Drawables.car_1_5, Rez.Drawables.car_1_6, Rez.Drawables.car_2_0, Rez.Drawables.car_2_1, Rez.Drawables.car_2_2, Rez.Drawables.car_2_3, Rez.Drawables.car_2_4, Rez.Drawables.car_2_5, Rez.Drawables.car_2_6, Rez.Drawables.car_3_0, Rez.Drawables.car_3_1, Rez.Drawables.car_3_2, Rez.Drawables.car_3_3, Rez.Drawables.car_shadow] as Array<ResourceId>;
}

function sheets() as Array<ResourceId> {
    return [Rez.Drawables.near_0, Rez.Drawables.near_1, Rez.Drawables.near_2, Rez.Drawables.near_3, Rez.Drawables.first_0, Rez.Drawables.first_1, Rez.Drawables.first_2, Rez.Drawables.first_3, Rez.Drawables.first_4, Rez.Drawables.far_0, Rez.Drawables.far_1, Rez.Drawables.far_2, Rez.Drawables.far_3, Rez.Drawables.far_4, Rez.Drawables.far_5, Rez.Drawables.far_6, Rez.Drawables.far_7, Rez.Drawables.roof_0, Rez.Drawables.roof_1, Rez.Drawables.roof_2] as Array<ResourceId>;
}

function wallSheets() as Array<ResourceId> {
    return [Rez.Drawables.cliff_0, Rez.Drawables.stones_0, Rez.Drawables.rail_0, Rez.Drawables.tunnel_0, Rez.Drawables.firs_0, Rez.Drawables.gantry_0, Rez.Drawables.portal_0, Rez.Drawables.cliff_1, Rez.Drawables.stones_1, Rez.Drawables.rail_1, Rez.Drawables.tunnel_1, Rez.Drawables.firs_1, Rez.Drawables.gantry_1, Rez.Drawables.portal_1] as Array<ResourceId>;
}

function spriteSheets() as Array<ResourceId> {
    return [Rez.Drawables.pine_0, Rez.Drawables.pine_1, Rez.Drawables.larch_0, Rez.Drawables.larch_1, Rez.Drawables.arrow_0, Rez.Drawables.arrow_1, Rez.Drawables.arrow_left_0, Rez.Drawables.arrow_left_1, Rez.Drawables.rocks_0, Rez.Drawables.rocks_1, Rez.Drawables.lamp_0, Rez.Drawables.lamp_1, Rez.Drawables.chalet_0, Rez.Drawables.chalet_1, Rez.Drawables.stand_0, Rez.Drawables.stand_1] as Array<ResourceId>;
}
